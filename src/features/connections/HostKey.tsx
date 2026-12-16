import { ShieldCheck } from 'lucide-react'

export type Trust = { fingerprint: string; previous?: string }
export function HostKey({ trust }: { trust: Trust }) {
  return (
    <div className="notice">
      <b>
        <ShieldCheck /> {trust.previous ? 'Host key changed!' : 'Verify the host key'}
      </b>
      <p>Compare this fingerprint with the server administrator before trusting it.</p>
      <code>{trust.fingerprint}</code>
      {trust.previous && (
        <p>
          Previous key
          <br />
          {trust.previous}
        </p>
      )}
    </div>
  )
}
