import { getErrorText } from '../text'

/** Outcome of a form on a settings page */
export function Result({ error, success }: { error: unknown; success?: string | false }) {
  if (error) {
    return (
      <p className="error" role="alert">
        {getErrorText(error)}
      </p>
    )
  }
  return (
    <p className="success" role="status">
      {success}
    </p>
  )
}
