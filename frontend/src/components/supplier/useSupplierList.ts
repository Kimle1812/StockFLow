import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { getSuppliers, getSupplierStatistics } from '../../api/supplierApi'
import type { Supplier, SupplierQuery, SupplierStatistics } from '../../api/supplierApi'
import type { PageResponse } from '../../api/categoryApi'
import { readToken } from '../../api/sessionToken'

const pageSizes = [5, 10, 20, 50]
const maxOffset = 2147483647

function keywordText(value: string) {
  return [...value.trim()].slice(0, 100).join('').trim() || undefined
}

function readQuery(params: URLSearchParams, admin: boolean): SupplierQuery {
  const single = (key: string) => params.getAll(key).length === 1 ? params.get(key) : null
  const rawSize = single('size')
  const size = rawSize && /^[0-9]+$/.test(rawSize) && pageSizes.includes(Number(rawSize)) ? Number(rawSize) : 10
  const rawPage = single('page') ?? '0'
  const page = /^[0-9]+$/.test(rawPage) && Number(rawPage) * size <= maxOffset ? Number(rawPage) : 0
  const status = single('status')
  return { keyword: keywordText(single('keyword') ?? ''), page, size,
    status: admin && (status === 'ACTIVE' || status === 'INACTIVE') ? status : undefined }
}

function writeQuery(query: SupplierQuery) {
  const params = new URLSearchParams()
  if (query.keyword) params.set('keyword', query.keyword)
  if (query.status) params.set('status', query.status)
  if (query.page) params.set('page', String(query.page))
  if (query.size !== 10) params.set('size', String(query.size))
  return params
}

type Load<T> = { token: string; attempt: number } &
  ({ data: T; error?: never } | { data?: never; error: string })
type PageLoad = Load<PageResponse<Supplier>> & { query: SupplierQuery }

function message(error: unknown) {
  const status = isAxiosError(error) ? error.response?.status : undefined
  if (status === 403) return 'Bạn không có quyền xem nhà cung cấp.'
  if (status === 400) return 'Điều kiện tìm kiếm hoặc phân trang không hợp lệ.'
  return 'Không thể tải danh sách nhà cung cấp.'
}

export function useSupplierList(token: string | null, admin: boolean) {
  const [params, setParams] = useSearchParams()
  const query = useMemo(() => readQuery(params, admin), [params, admin])
  const canonical = writeQuery(query).toString()
  const url = params.toString()
  const [draft, setDraft] = useState<{ url: URLSearchParams; text: string }>()
  const searchText = draft?.url === params ? draft.text : query.keyword ?? ''
  const pendingKeyword = keywordText(searchText)
  const [listAttempt, retryList] = useState(0)
  const [statsAttempt, retryStats] = useState(0)
  const [list, setList] = useState<PageLoad>()
  const [stats, setStats] = useState<Load<SupplierStatistics>>()
  const listId = useRef(0)
  const statsId = useRef(0)
  const recovery = useRef<{ token: string; target: string } | undefined>(undefined)

  useEffect(() => {
    if (url !== canonical) setParams(canonical, { replace: true })
  }, [url, canonical, setParams])

  useEffect(() => {
    if (!token || pendingKeyword === query.keyword || url !== canonical) return
    const timer = window.setTimeout(() => {
      if (readToken() === token) setParams(writeQuery({ ...query, keyword: pendingKeyword, page: 0 }))
    }, pendingKeyword ? 350 : 0)
    return () => window.clearTimeout(timer)
  }, [token, pendingKeyword, url, canonical, query, setParams])

  useEffect(() => {
    if (!token || url !== canonical) return
    const request = new AbortController()
    const id = ++listId.current
    const recovering = recovery.current?.token === token && recovery.current.target === canonical
    if (!recovering) recovery.current = undefined
    const isCurrent = () => !request.signal.aborted && readToken() === token && id === listId.current
    getSuppliers(query, request.signal).then(data => {
      if (!isCurrent()) return
      const lastPage = Math.max(0, data.totalPages - 1)
      if (!recovering && query.page > lastPage) {
        const target = writeQuery({ ...query, page: lastPage }).toString()
        recovery.current = { token, target }
        setParams(target, { replace: true })
      } else {
        if (query.page <= lastPage) recovery.current = undefined
        setList({ token, attempt: listAttempt, query, data })
      }
    }).catch(error => {
      if (isCurrent() && !(isAxiosError(error) && error.response?.status === 401)) {
        setList({ token, attempt: listAttempt, query, error: message(error) })
      }
    })
    return () => request.abort()
  }, [token, query, url, canonical, listAttempt, setParams])

  useEffect(() => {
    if (!token) return
    const request = new AbortController()
    const id = ++statsId.current
    const isCurrent = () => !request.signal.aborted && readToken() === token && id === statsId.current
    getSupplierStatistics(request.signal).then(data => {
      if (isCurrent()) setStats({ token, attempt: statsAttempt, data })
    }).catch(error => {
      if (isCurrent() && !(isAxiosError(error) && error.response?.status === 401)) {
        setStats({ token, attempt: statsAttempt, error: 'Không thể tải thống kê nhà cung cấp.' })
      }
    })
    return () => request.abort()
  }, [token, statsAttempt])

  function change(next: SupplierQuery) {
    setDraft(undefined)
    const nextUrl = writeQuery(next).toString()
    if (nextUrl !== url) setParams(nextUrl)
  }

  const refreshList = () => { recovery.current = undefined; retryList(value => value + 1) }
  const refreshStats = () => retryStats(value => value + 1)
  function refreshAfterMutation(created = false) {
    if (created) {
      const current = readQuery(new URLSearchParams(window.location.search), admin)
      setParams(writeQuery({ ...current, page: 0 }), { replace: true })
    }
    refreshList()
    refreshStats()
  }

  const result = list?.token === token && list?.query === query && list.attempt === listAttempt ? list : undefined
  const statistics = stats?.token === token && stats?.attempt === statsAttempt ? stats : undefined
  const pagination = list?.token === token && list.query.keyword === query.keyword
    && list.query.status === query.status && list.query.size === query.size ? list.data : undefined
  return {
    query, searchText, result, pagination, statistics, refreshList, refreshStats, refreshAfterMutation,
    setSearchText: (text: string) => setDraft({ url: params, text }),
    setStatus: (status: SupplierQuery['status']) => change({ ...query, keyword: pendingKeyword, status, page: 0 }),
    reset: () => change({ page: 0, size: query.size }),
    paginate: (page: number, size: number) => change({ ...query, keyword: pendingKeyword, size,
      page: size !== query.size || pendingKeyword !== query.keyword ? 0 : page - 1 }),
  }
}
