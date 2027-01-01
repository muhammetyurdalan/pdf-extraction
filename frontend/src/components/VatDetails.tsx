import type { Vat } from '../api'
import { formatDate, formatMoney, formatPeriod } from '../text'
import { Modal } from './Dialog'

interface Props {
  vat: Vat
  onEdit: () => void
  onClose: () => void
}

/** A record to read only */
export function VatDetails({ vat, onEdit, onClose }: Props) {
  const item = (label: string, value: string | null | undefined, className?: string) => (
    <div className={className}>
      <dt>{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  )

  return (
    <Modal className="wide" title="Kayıt bilgileri" onClose={onClose}>
      <dl className="dialog-body details">
        {item('Fatura tarihi', vat.invoiceDate && formatDate(vat.invoiceDate))}
        {item('KDV dönemi', vat.period && formatPeriod(vat.period))}
        {item('Fatura no', vat.invoiceNumber)}
        {item('Seri', vat.invoiceSeries)}
        {item('Satıcı unvanı', vat.sellerName, 'span')}
        {item('Satıcı VKN / TCKN', vat.sellerTaxNumber)}
        {item('GGB tescil no', vat.customsNumber)}
        {item('Mal / hizmet cinsi', vat.goodsDescription, 'span')}
        {item('Miktar', vat.goodsQuantity, 'span')}
        {item('KDV hariç tutar (TL)', vat.netAmount && formatMoney(vat.netAmount))}
        {item('KDV (TL)', vat.vatAmount && formatMoney(vat.vatAmount))}
        {item(
          '2 No’lu beyannamede ödenen KDV (TL)',
          vat.withheldVatAmount && formatMoney(vat.withheldVatAmount),
        )}
        {item(
          'Tevkifata tabi olmayan KDV (TL)',
          vat.nonWithheldVatAmount && formatMoney(vat.nonWithheldVatAmount),
        )}
        {item(
          'Toplam indirilen KDV (TL)',
          vat.deductedVatAmount && formatMoney(vat.deductedVatAmount),
        )}
      </dl>
      <div className="dialog-actions">
        <button type="button" className="button" onClick={onEdit}>
          Düzenle
        </button>
        <button type="button" className="button primary" onClick={onClose}>
          Kapat
        </button>
      </div>
    </Modal>
  )
}
