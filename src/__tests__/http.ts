import { AxiosError, type AxiosResponse } from 'axios'

// A failed API call with this status and body
export const httpError = (status: number, data?: unknown) =>
  new AxiosError('Request failed', AxiosError.ERR_BAD_REQUEST, undefined, undefined, {
    status,
    data,
  } as AxiosResponse)
