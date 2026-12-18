import pino from 'pino'

type LogData = Record<string, unknown>

const baseLogger = pino({
  browser: {
    asObject: true,
  },
  base: {
    app: 'public-web',
    env: import.meta.env.MODE,
  },
})

export const logger = {
  info: (msg: string, data: LogData = {}) => baseLogger.info(data, msg),
  error: (msg: string, data: LogData = {}) => baseLogger.error(data, msg),
}
