/**
 * 定时任务调度表达式 → 人话描述。
 *
 * <p>
 * 只覆盖 xxl-job 常用写法（秒 分 时 日 月 周 [年]，Quartz 风格），
 * 解析不了时返回空串，由调用方回退展示原始表达式，避免出现误导性文案。
 * </p>
 */

import cronstrue from 'cronstrue/i18n'

const WEEK_NAMES: Record<string, string> = {
  SUN: '星期日',
  MON: '星期一',
  TUE: '星期二',
  WED: '星期三',
  THU: '星期四',
  FRI: '星期五',
  SAT: '星期六',
  '1': '星期日',
  '2': '星期一',
  '3': '星期二',
  '4': '星期三',
  '5': '星期四',
  '6': '星期五',
  '7': '星期六'
}

const pad = (v: string | number) => String(v).padStart(2, '0')

const isWild = (f?: string) => f === '*' || f === '?'
const isNum = (f?: string) => !!f && /^\d+$/.test(f)

/** 取出步长写法（形如 0/5、星号/5、5/5）里的步长数字 */
const stepOf = (f?: string): number | null => {
  if (!f) return null
  const m = f.match(/^(\d+|\*)\/(\d+)$/)
  return m ? Number(m[2]) : null
}

/** 每 N 秒 / 每 N 分钟 / 每 N 小时 */
function intervalText(sec: string, min: string, hour: string, dom: string, mon: string, dow: string): string {
  const dayAll = (isWild(dom) || dom === '*') && isWild(dow)
  if (!dayAll) return ''

  const secStep = stepOf(sec)
  if (secStep && isWild(min) && isWild(hour)) {
    return `每 ${secStep} 秒执行`
  }
  const minStep = stepOf(min)
  if (minStep && isWild(hour) && (sec === '0' || isWild(sec))) {
    return minStep === 1 ? '每分钟执行' : `每 ${minStep} 分钟执行`
  }
  const hourStep = stepOf(hour)
  if (hourStep && (min === '0' || isWild(min)) && (sec === '0' || isWild(sec))) {
    return `每 ${hourStep} 小时执行`
  }
  return ''
}

/** 每天 / 每周X / 每月X日 / 每年X月X日 */
function dayText(dom: string, mon: string, dow: string): string {
  if (isWild(dow) && isWild(dom)) {
    return mon === '*' ? '每天' : `每年 ${mon} 月每天`
  }
  if (isWild(dow) && isNum(dom)) {
    return mon === '*'
      ? `每月 ${Number(dom)} 日`
      : `每年 ${Number(mon)} 月 ${Number(dom)} 日`
  }
  if (isWild(dom) && !isWild(dow)) {
    if (/^[A-Z]{3}-[A-Z]{3}$/.test(dow)) {
      const [from, to] = dow.split('-')
      return `每${WEEK_NAMES[from] || from}到${WEEK_NAMES[to] || to}`
    }
    if (dow.includes(',')) {
      const names = dow
        .split(',')
        .map((d) => WEEK_NAMES[d] || d)
        .join('、')
      return `每${names}`
    }
    return `每${WEEK_NAMES[dow] || dow}`
  }
  return ''
}

/** 常见写法解析不了时，用 cronstrue 兜底（覆盖范围更广，措辞略生硬） */
function fallbackText(expr: string): string {
  try {
    return cronstrue.toString(expr, {
      locale: 'zh_CN',
      use24HourTimeFormat: true,
      throwExceptionOnParseError: true
    })
  } catch {
    return ''
  }
}

/**
 * 描述 cron 表达式
 * @param expr 如 `0 15 * * * ?`、`0 0 12 ? * WED`、`0/2 * * * * ?`
 * @returns 人话描述；无法识别时返回空串
 */
export function describeCron(expr?: string | null): string {
  if (!expr) return ''
  const parts = expr.trim().split(/\s+/)
  if (parts.length < 6) return ''
  const [sec, min, hour, dom, mon, dow] = parts

  const interval = intervalText(sec, min, hour, dom, mon, dow)
  if (interval) return interval

  if (isNum(sec) && isNum(min) && isNum(hour)) {
    const time = `${pad(hour)}:${pad(min)}` + (sec === '0' ? '' : `:${pad(sec)}`)
    const day = dayText(dom, mon, dow)
    return `${day || '每天'} ${time} 执行`
  }

  // 每小时的第 N 分钟，如 0 15 * * * ?
  if (isNum(min) && isWild(hour) && (sec === '0' || isWild(sec))) {
    return `每小时的第 ${Number(min)} 分钟执行`
  }

  if (isWild(min) && isNum(hour)) {
    return `${dayText(dom, mon, dow) || '每天'} ${pad(hour)} 点的每分钟执行`
  }
  return fallbackText(expr)
}

/**
 * 固定频率（秒）→ 人话
 */
export function describeFixRate(seconds?: string | number | null): string {
  const value = Number(seconds)
  if (!value || Number.isNaN(value)) return ''
  if (value % 3600 === 0) return `每 ${value / 3600} 小时执行`
  if (value % 60 === 0) return `每 ${value / 60} 分钟执行`
  return `每 ${value} 秒执行`
}

/**
 * 调度配置整体描述：按调度类型分派
 */
export function describeSchedule(scheduleType?: string | null, conf?: string | null): string {
  if (!conf) return ''
  if (scheduleType === 'FIX_RATE') return describeFixRate(conf)
  if (scheduleType === 'CRON') return describeCron(conf)
  return ''
}
