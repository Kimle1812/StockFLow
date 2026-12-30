import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { StaffStatus } from '../../api/staffAccountApi'

export const staffPageSizes = [5, 10, 20, 50]
const statuses = new Set<string>(['ACTIVE', 'PENDING', 'LOCKED', 'REJECTED'])

function keywordText(value: string) {
  return [...value.trim()].slice(0, 100).join('').trim() || undefined
}

function read(params: URLSearchParams) {
  const single = (name: string) => params.getAll(name).length === 1 ? params.get(name) ?? '' : ''
  const status = single('status')
  const rawSize = single('size')
  const size = /^\d+$/.test(rawSize) && staffPageSizes.includes(Number(rawSize)) ? Number(rawSize) : 10
  const rawPage = single('page')
  const page = /^\d+$/.test(rawPage) && Number(rawPage) * size <= 2147483647 ? Number(rawPage) : 0
  return { keyword: keywordText(single('keyword')), status: statuses.has(status) ? status as StaffStatus : undefined,
    page, size }
}

function serialize(query: ReturnType<typeof read>) {
  const params = new URLSearchParams()
  if (query.keyword) params.set('keyword', query.keyword)
  if (query.status) params.set('status', query.status)
  if (query.page) params.set('page', String(query.page))
  if (query.size !== 10) params.set('size', String(query.size))
  return params.toString()
}

export function useStaffQuery(token: string) {
  const [params, setParams] = useSearchParams()
  const query = useMemo(() => read(params), [params])
  const url = params.toString()
  const canonical = serialize(query)
  const [draft, setDraft] = useState<{ params: URLSearchParams; value: string }>()
  const searchText = draft?.params === params ? draft.value : query.keyword ?? ''
  const pendingKeyword = keywordText(searchText)

  useEffect(() => {
    if (url !== canonical) setParams(canonical, { replace: true })
  }, [canonical, setParams, url])

  useEffect(() => {
    if (url !== canonical || pendingKeyword === query.keyword) return
    const timer = window.setTimeout(() => setParams(serialize({ ...query, keyword: pendingKeyword, page: 0 })),
      pendingKeyword ? 350 : 0)
    return () => window.clearTimeout(timer)
  }, [canonical, pendingKeyword, query, setParams, token, url])

  function change(next: typeof query, replace = false) {
    setDraft(undefined)
    const value = serialize(next)
    if (value !== url) setParams(value, { replace })
  }

  const recover = useCallback((page: number) => setParams(serialize({ ...query, page }), { replace: true }),
    [query, setParams])

  return {
    query, searchText, ready: url === canonical, recover,
    type: (value: string) => setDraft({ params, value: [...value].slice(0, 100).join('') }),
    search: (value: string) => change({ ...query, keyword: keywordText(value), page: 0 }),
    filter: (status?: StaffStatus) => change({ ...query, status, keyword: pendingKeyword, page: 0 }),
    reset: () => change({ keyword: undefined, status: undefined, page: 0, size: query.size }),
    paginate: (page: number, size: number) => change({ ...query, size, keyword: pendingKeyword,
      page: size !== query.size || pendingKeyword !== query.keyword ? 0 : page - 1 }),
    resetPageAfterCreate: () => change({ ...read(new URLSearchParams(window.location.search)), page: 0 }, true),
  }
}
