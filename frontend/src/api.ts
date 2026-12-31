export type Role = 'ADMIN' | 'MANAGER' | 'ACCOUNTANT'
export type ImportWarning = 'TOTAL_MISMATCH' | 'WITHHOLDING_NOT_FOUND'

export type ColorScheme = 'LIGHT' | 'DARK' | 'AUTO'

/** Colours are uppercase "#RRGGBB" */
export interface Look {
  colorScheme: ColorScheme
  primaryColor: string
  surfaceColor: string
}

export interface Company {
  name: string
  /** Null until the admin of a company from before registration fills it in */
  taxNumber: string | null
}

export interface Registration {
  companyName: string
  taxNumber: string
  firstName: string
  lastName: string
  email: string
  password: string
}

export interface User extends Look {
  company: Company
  id: string
  email: string
  firstName: string
  lastName: string
  name: string
  role: Role
  isActive: boolean
}

/** Amounts are decimal strings ("1234.50"), dates are ISO strings. */
export interface VatInput {
  invoiceDate: string
  invoiceSeries: string
  invoiceNumber: string
  sellerName: string
  sellerTaxNumber: string
  goodsDescription: string
  goodsQuantity: string
  netAmount: string
  vatAmount: string
  nonWithheldVatAmount: string
  withheldVatAmount: string
  deductedVatAmount: string
  customsNumber: string
  period: string
}

/** Date and amounts are null when they could not be read from the PDF. */
export type Vat = Omit<VatInput, NullableKey> & Record<NullableKey, string | null> & { id: string }

type NullableKey =
  | 'invoiceDate'
  | 'netAmount'
  | 'vatAmount'
  | 'nonWithheldVatAmount'
  | 'deductedVatAmount'

export interface Seller {
  name: string
  taxNumber: string
}

export type Totals = Pick<
  VatInput,
  'netAmount' | 'vatAmount' | 'nonWithheldVatAmount' | 'withheldVatAmount' | 'deductedVatAmount'
>

interface Range {
  gte?: string
  lte?: string
}

export interface VatFilters {
  search?: string
  invoiceDate?: Range
  period?: { inList: string[] }
  sellerTaxNumber?: { inList: string[] }
  netAmount?: Range
  vatAmount?: Range
  withheld?: boolean
  incomplete?: boolean
}

export type Direction = 'ASC_NULLS_LAST' | 'DESC_NULLS_LAST'

const TOKEN_KEY = 'pdf-extraction-token'
const SIGNED_OUT_CODES = ['ERR002', 'ERR003', 'ERR010', 'ERR029']

let token = localStorage.getItem(TOKEN_KEY)
let onSignedOut = () => {}

export const getToken = () => token

export function setToken(value: string | null) {
  token = value
  if (value) localStorage.setItem(TOKEN_KEY, value)
  else localStorage.removeItem(TOKEN_KEY)
}

export function setSignedOutHandler(handler: () => void) {
  onSignedOut = handler
}

export class ApiError extends Error {
  code: string
  fields: string[]
  row?: number
  warnings: ImportWarning[]

  constructor(
    code: string,
    fields: string[] = [],
    row?: number,
    warnings: ImportWarning[] = [],
  ) {
    super(code)
    this.code = code
    this.fields = fields
    this.row = row
    this.warnings = warnings
  }
}

function parseError(message: string) {
  try {
    const { code, fields, row, warnings } = JSON.parse(message)
    return new ApiError(code, fields, row, warnings)
  } catch {
    return new ApiError('UNKNOWN')
  }
}

async function request<T>(query: string, variables: Record<string, unknown> = {}, file?: File) {
  const headers: Record<string, string> = {}
  if (token) headers.authorization = token
  let body: BodyInit
  if (file) {
    // GraphQL multipart request: the file fills variables.data.file
    const form = new FormData()
    form.append('operations', JSON.stringify({ query, variables }))
    form.append('map', JSON.stringify({ 0: ['variables.data.file'] }))
    form.append('0', file)
    body = form
  } else {
    headers['content-type'] = 'application/json'
    body = JSON.stringify({ query, variables })
  }

  let response: Response
  try {
    response = await fetch('/api/graphql/', { method: 'POST', headers, body })
  } catch {
    throw new ApiError('NETWORK')
  }
  if (response.status === 413) throw new ApiError('ERR023')
  if (!response.ok) throw new ApiError('UNKNOWN')

  const result = await response.json()
  if (result.errors?.length) {
    const error = parseError(result.errors[0].message)
    if (token && SIGNED_OUT_CODES.includes(error.code)) onSignedOut()
    throw error
  }
  return result.data as T
}

const USER = `id email firstName lastName name role isActive
  colorScheme primaryColor surfaceColor company { name taxNumber }`
const VAT = `id invoiceDate invoiceSeries invoiceNumber sellerName sellerTaxNumber
  goodsDescription goodsQuantity netAmount vatAmount nonWithheldVatAmount
  withheldVatAmount deductedVatAmount customsNumber period`

export const api = {
  signIn: (data: { email: string; password: string }) =>
    request<{ signIn: { token: string } }>(
      'mutation($data: SignIn!) { signIn(data: $data) { token } }',
      { data },
    ).then((r) => r.signIn.token),

  registerCompany: (data: Registration) =>
    request<{ registerCompany: { token: string } }>(
      'mutation($data: RegisterCompany!) { registerCompany(data: $data) { token } }',
      { data },
    ).then((r) => r.registerCompany.token),

  updateCompany: (data: { name: string; taxNumber: string }) =>
    request('mutation($data: UpdateCompany!) { updateCompany(data: $data) { id } }', { data }),

  user: () => request<{ user: User }>(`{ user { ${USER} } }`).then((r) => r.user),

  updateProfile: (data: Partial<Look & Pick<User, 'firstName' | 'lastName'>>) =>
    request('mutation($data: UpdateUser!) { updateUser(data: $data) { id } }', { data }),

  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    request('mutation($data: ChangePassword!) { changePassword(data: $data) { success } }', {
      data,
    }),

  users: () =>
    request<{ users: { users: User[] } }>(
      `{ users(ordering: [{ firstName: ASC }], pagination: { limit: 200 }) { users { ${USER} } } }`,
    ).then((r) => r.users.users),

  createUser: (data: object) =>
    request(`mutation($data: CreateUser!) { createUser(data: $data) { id } }`, { data }),

  updateUser: (data: object) =>
    request(`mutation($data: UpdateAdminUser!) { updateAdminUser(data: $data) { id } }`, { data }),

  periods: () => request<{ vatPeriods: string[] }>('{ vatPeriods }').then((r) => r.vatPeriods),

  sellers: () =>
    request<{ vatSellers: Seller[] }>('{ vatSellers { name taxNumber } }').then(
      (r) => r.vatSellers,
    ),

  vats: (variables: {
    filters: VatFilters
    ordering: Record<string, Direction>[]
    pagination: { offset: number; limit: number }
  }) =>
    request<{ vats: { vats: Vat[]; count: number; totals: Totals } }>(
      `query($filters: VatFilter, $ordering: [VatOrder!], $pagination: OffsetPaginationInput) {
        vats(filters: $filters, ordering: $ordering, pagination: $pagination) {
          count
          totals {
            netAmount vatAmount nonWithheldVatAmount withheldVatAmount deductedVatAmount
          }
          vats { ${VAT} }
        }
      }`,
      variables,
    ).then((r) => r.vats),

  createVat: (data: VatInput) =>
    request<{ createVat: Vat }>(
      `mutation($data: CreateVat!) { createVat(data: $data) { ${VAT} } }`,
      { data },
    ).then((r) => r.createVat),

  updateVat: (data: Vat) =>
    request<{ updateVat: Vat }>(
      `mutation($data: UpdateVat!) { updateVat(data: $data) { ${VAT} } }`,
      { data },
    ).then((r) => r.updateVat),

  deleteVats: (ids: string[]) =>
    request('mutation($ids: [ID!]!) { deleteVats(ids: $ids) { success } }', { ids }),

  exportVats: (filters: VatFilters) =>
    request<{ exportVats: { name: string; content: string } }>(
      'query($filters: VatFilter) { exportVats(filters: $filters) { name content } }',
      { filters },
    ).then((r) => r.exportVats),

  importPdf: (file: File, period?: string, allowMissing = false) =>
    request<{ importPdf: { vat: Vat; warnings: ImportWarning[] } }>(
      `mutation($data: ImportPdf!) {
        importPdf(data: $data) { warnings vat { ${VAT} } }
      }`,
      { data: { file: null, period, allowMissing } },
      file,
    ).then((r) => r.importPdf),

  importExcel: (file: File) =>
    request<{ importExcel: { createdCount: number; skippedCount: number } }>(
      `mutation($data: ImportExcel!) {
        importExcel(data: $data) { createdCount skippedCount }
      }`,
      { data: { file: null } },
      file,
    ).then((r) => r.importExcel),
}
