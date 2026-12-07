// The same plate the home page shows in «Члени Спілки в нашій команді».
function MemberPlate({ member, dim = false }) {
  const url = member.register_id ? `https://sfnu.ua/?rieltor=${member.register_id}` : null
  const body = (
    <>
      <b>{member.full_name || 'Ім’я'}</b>
      <span>{member.role ? `${member.role} · ` : ''}свідоцтво №{member.sfnu_no || '…'}</span>
    </>
  )
  return url
    ? <a className={`ce-plate ${dim ? 'is-dim' : ''}`} href={url} target="_blank" rel="noopener noreferrer">{body}</a>
    : <span className={`ce-plate ${dim ? 'is-dim' : ''}`}>{body}</span>
}

export default MemberPlate
