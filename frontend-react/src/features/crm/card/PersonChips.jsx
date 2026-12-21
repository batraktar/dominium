// The two roles a person can have at once: owner (an object names them) and client (a lead or deal has their phone).
function PersonChips({ p }) {
  return (
    <span className="crm-pchips">
      {p.owner ? <b className="is-owner">Власник{p.objects > 1 ? ` · ${p.objects}` : ''}</b> : null}
      {p.client ? <b className="is-client">Клієнт</b> : null}
      {p.realtsoft ? <b className="is-rs">Realtsoft</b> : null}
    </span>
  )
}

export default PersonChips
