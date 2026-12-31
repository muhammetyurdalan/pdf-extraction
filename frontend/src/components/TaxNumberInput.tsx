interface Props {
  value: string
  onChange: (value: string) => void
}

export function TaxNumberInput({ value, onChange }: Props) {
  return (
    <input
      inputMode="numeric"
      autoComplete="off"
      required
      pattern="[0-9]{10,11}"
      title="10 haneli VKN veya 11 haneli TCKN"
      maxLength={11}
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
    />
  )
}
