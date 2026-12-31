import { ApiError, type ImportWarning, type Role } from './api'

export const ROLES: Record<Role, string> = {
  ADMIN: 'Yönetici',
  MANAGER: 'Müdür',
  ACCOUNTANT: 'Muhasebeci',
}

export const FIELDS: Record<string, string> = {
  invoice_date: 'Fatura tarihi',
  invoice_series: 'Fatura serisi',
  invoice_number: 'Fatura no',
  seller_name: 'Satıcı unvanı',
  seller_tax_number: 'Satıcı VKN/TCKN',
  goods_description: 'Mal/hizmet cinsi',
  goods_quantity: 'Miktar',
  net_amount: 'KDV hariç tutar',
  vat_amount: 'KDV',
  non_withheld_vat_amount: 'Tevkifata tabi olmayan KDV',
  withheld_vat_amount: '2 No’lu beyannamede ödenen KDV',
  deducted_vat_amount: 'Toplam indirilen KDV',
  customs_number: 'GGB tescil no',
  period: 'KDV dönemi',
  email: 'E-posta',
  first_name: 'Ad',
  last_name: 'Soyad',
  name: 'Kurum unvanı',
  tax_number: 'VKN / TCKN',
}

const ERRORS: Record<string, string> = {
  NETWORK: 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.',
  ERR001: 'Bu işlem için yetkiniz yok.',
  ERR002: 'Oturumunuz geçersiz. Tekrar giriş yapın.',
  ERR003: 'Oturumunuzun süresi doldu. Tekrar giriş yapın.',
  ERR010: 'E-posta veya şifre hatalı.',
  ERR011: 'Bu e-posta ile kayıtlı bir kullanıcı var.',
  ERR012: 'Şifre çok zayıf. En az 8 karakter olmalı, yaygın veya yalnızca rakam olmamalı.',
  ERR013: 'Kayıt bulunamadı. Silinmiş olabilir.',
  ERR015: 'Bu fatura zaten kayıtlı.',
  FILE_PDF: 'Yalnızca PDF biçimindeki e-Fatura ve e-Arşiv faturaları yüklenebilir.',
  FILE_XLS: 'Yalnızca .xls biçimindeki dosyalar yüklenebilir.',
  ERR017: 'Dosya okunamadı. PDF değil, bozuk veya şifreli olabilir.',
  ERR018: 'PDF’te metin yok. Taranmış belgeler okunamıyor, faturayı Manuel seçeneğiyle ekleyin.',
  ERR019: 'Dövizli fatura. TL tutarlarla Manuel seçeneğinden ekleyin.',
  ERR020: 'Excel dosyası okunamadı. Dosya .xls biçiminde olmalı.',
  ERR021: 'Sütunlar İndirilecek KDV Listesi biçimiyle eşleşmiyor.',
  ERR023: 'Dosya 4 MB’tan büyük.',
  ERR024: 'Kendi hesabınızı pasife alamaz veya rolünüzü değiştiremezsiniz.',
  ERR025: 'Bir Excel dosyasına sığmayacak kadar çok kayıt var. Dönem seçerek daraltın.',
  ERR026: 'Mevcut şifreniz hatalı.',
  ERR028:
    'Bu VKN/TCKN ile kayıtlı bir kurum var. Kurumunuzun yöneticisinden sizi kullanıcı olarak eklemesini isteyin.',
  ERR029: 'Hesabınız bir kuruma bağlı değil. Kurumunuzun yöneticisine başvurun.',
  ERR027: 'Bu PDF bir faturaya benzemiyor. e-Fatura veya e-Arşiv faturası yükleyin.',
}

/** The file itself is not usable, whatever is in it */
const FORMAT_CODES = ['FILE_PDF', 'FILE_XLS', 'ERR017', 'ERR018', 'ERR020', 'ERR021', 'ERR027']

export const isFormatError = (error: unknown) =>
  error instanceof ApiError && FORMAT_CODES.includes(error.code)

export const WARNINGS: Record<ImportWarning, string> = {
  TOTAL_MISMATCH: 'Faturadaki toplamlar birbirini tutmuyor, tutarları kontrol edin.',
  WITHHOLDING_NOT_FOUND: 'Tevkifatlı fatura, ama tevkifat tutarı bulunamadı. KDV dağılımını düzeltin.',
}

export function getErrorText(error: unknown) {
  if (!(error instanceof ApiError)) return 'Beklenmeyen bir hata oluştu. Tekrar deneyin.'
  const fields = error.fields.map((field) => FIELDS[field] ?? field).join(', ')
  if (error.code === 'ERR014') return `Şu alanlar geçersiz: ${fields}.`
  if (error.code === 'ERR022') {
    return `Excel’in ${error.row}. satırı geçersiz (${fields}). Hiçbir kayıt eklenmedi.`
  }
  return ERRORS[error.code] ?? 'Beklenmeyen bir hata oluştu. Tekrar deneyin.'
}

const FOLDED: Record<string, string> = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c' }

/** For comparing: "Işıldar" and "ISILDAR" -> "isildar" */
export const fold = (text: string) =>
  text.toLocaleLowerCase('tr').replace(/[ışğüöç]/g, (char) => FOLDED[char]!)

const moneyFormat = new Intl.NumberFormat('tr-TR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const monthFormat = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' })

export const formatMoney = (value: string | null) =>
  value === null ? '' : moneyFormat.format(Number(value))
export const formatDate = (value: string | null) => (value ?? '').split('-').reverse().join('.')
export const formatPeriod = (period: string) =>
  monthFormat.format(new Date(Number(period.slice(0, 4)), Number(period.slice(4)) - 1))

/** "1.234,56", "1234,56" and "1234.56" -> "1234.56"; null when it is not an amount. */
export function parseMoney(text: string) {
  let value = text.replace(/\s/g, '')
  if (value.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(value)) {
    value = value.replaceAll('.', '').replace(',', '.')
  }
  return /^\d+(\.\d{1,2})?$/.test(value) ? value : null
}
