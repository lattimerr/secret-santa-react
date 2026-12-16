import React, { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Gift, Upload, Users, Shuffle, Download, Plus, Pencil, Trash2, Search, Copy, ExternalLink, LockKeyhole, Snowflake, RotateCcw } from 'lucide-react'
import './styles.css'

const API = '/api'
const uid = () => crypto.randomUUID()
const blank = () => ({ id: uid(), name: '', email: '', exclusions: [] })

async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers || {}) }
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`)
  return data
}
function downloadCsv(filename, rows) {
  const quote = value => `"${String(value ?? '').replaceAll('"', '""')}"`
  const csv = rows.map(row => row.map(quote).join(',')).join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}
function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i], next = text[i + 1]
    if (c === '"' && quoted && next === '"') { cell += '"'; i++ }
    else if (c === '"') quoted = !quoted
    else if (c === ',' && !quoted) { row.push(cell); cell = '' }
    else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && next === '\n') i++
      row.push(cell); if (row.some(v => v.trim())) rows.push(row); row = []; cell = ''
    } else cell += c
  }
  row.push(cell); if (row.some(v => v.trim())) rows.push(row)
  return rows
}
function App() {
  const [event, setEvent] = useState(null)
  const [adminKey, setAdminKey] = useState('')
  const [eventName, setEventName] = useState('Winter Giving Secret Santa')
  const [participants, setParticipants] = useState([])
  const [assignments, setAssignments] = useState([])
  const [links, setLinks] = useState([])
  const [tab, setTab] = useState('people')
  const [banner, setBanner] = useState({ type: '', text: '' })
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(blank())
  const [paste, setPaste] = useState('')
  const [loading, setLoading] = useState(false)
  const [reveal, setReveal] = useState(null)
  const [revealed, setRevealed] = useState(false)
  const [tokenInput, setTokenInput] = useState('')
  const [xlsxReady, setXlsxReady] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem('wg-admin')
    if (saved) {
      try {
        const data = JSON.parse(saved)
        setEvent(data.event); setAdminKey(data.adminKey)
      } catch { localStorage.removeItem('wg-admin') }
    }
    const token = new URLSearchParams(location.search).get('reveal')
    if (token) { setTokenInput(token); setTab('reveal'); loadReveal(token) }
    const script = document.createElement('script')
    script.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'
    script.onload = () => setXlsxReady(true)
    script.async = true
    document.head.appendChild(script)
    return () => script.remove()
  }, [])

  useEffect(() => {
    if (event?.id) {
      try { setLinks(JSON.parse(localStorage.getItem(`wg-links-${event.id}`) || '[]')) }
      catch { setLinks([]) }
    }
  }, [event?.id])

  useEffect(() => { if (event && adminKey) refresh().catch(e => notify(e.message, 'error')) }, [event?.id])

  function notify(text, type = 'success') {
    setBanner({ text, type }); window.clearTimeout(notify.timer)
    notify.timer = window.setTimeout(() => setBanner({ text: '', type: '' }), 5500)
  }
  async function refresh() {
    if (!event || !adminKey) return
    const data = await api(`/events/${event.id}`, { headers: { 'x-admin-key': adminKey } })
    setEvent(data.event); setParticipants(data.participants); setAssignments(data.assignments)
  }
  async function createEvent(e) {
    e?.preventDefault(); setLoading(true)
    try {
      const data = await api('/events', { method: 'POST', body: JSON.stringify({ name: eventName }) })
      setEvent({ id: data.id, name: data.name, drawnAt: null }); setAdminKey(data.adminKey)
      localStorage.setItem('wg-admin', JSON.stringify({ event: { id: data.id, name: data.name }, adminKey: data.adminKey }))
      notify('Your exchange has been created. Add the participants below.')
    } catch (e) { notify(e.message, 'error') } finally { setLoading(false) }
  }
  function logout() {
    if (!confirm('Remove this organiser session from this browser? Your online event will remain on Cloudflare.')) return
    localStorage.removeItem('wg-admin'); if (event?.id) localStorage.removeItem(`wg-links-${event.id}`); setEvent(null); setAdminKey(''); setParticipants([]); setAssignments([]); setLinks([])
  }
  function saveForm(e) {
    e.preventDefault()
    const name = form.name.trim()
    if (!name) return notify('Enter a participant name.', 'error')
    const duplicate = participants.some(p => p.name.toLowerCase() === name.toLowerCase() && p.id !== editing)
    if (duplicate) return notify('That name is already on the list. Use unique names.', 'error')
    const next = editing
      ? participants.map(p => p.id === editing ? { ...form, name } : p)
      : [...participants, { ...form, name }]
    setParticipants(next); setEditing(null); setForm(blank()); notify('Participant updated locally. Remember to save changes.')
  }
  function editPerson(p) { setEditing(p.id); setForm({ ...p, exclusions: [...p.exclusions] }); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  function removePerson(id) {
    const p = participants.find(x => x.id === id)
    if (!confirm(`Remove ${p?.name || 'this participant'}?`)) return
    setParticipants(prev => prev.filter(x => x.id !== id).map(x => ({ ...x, exclusions: x.exclusions.filter(n => n.toLowerCase() !== p.name.toLowerCase()) })))
  }
  function addSample() {
    const names = ['Alex Morgan','Amara Nsubuga','Brian Okello','Cathy Namusoke','Daniel Kato','Diana Achieng','Edwin Ssemanda','Esther Nakato','Faridah Nanyonga','Frank Mugisha','Grace Atim','Henry Kintu','Irene Namuli','Isaac Ouma','Joan Nakitto','Joel Wanyama','Karen Akello','Kevin Ssekandi','Lydia Nansubuga','Mark Ocen','Martha Nambasa','Michael Tendo','Miriam Auma','Nathan Kiggundu','Olivia Namutebi','Patrick Ojara','Pauline Nakaweesi','Peter Ssebugwawo','Rachel Ayo','Robert Kizito','Sarah Nakimuli','Simon Odongo','Stella Nankya','Timothy Lule','Vanessa Auma','Victor Bukenya']
    if (participants.length && !confirm('Replace the current participant list with the 36 sample names?')) return
    setParticipants(names.map(name => ({ ...blank(), name }))); setAssignments([]); setLinks([])
    notify('Loaded 36 example participants. Replace them with your real list before drawing.')
  }
  function importRows(rows) {
    if (!rows.length) return notify('No participant rows were found.', 'error')
    const headers = rows[0].map(x => String(x).trim().toLowerCase())
    const nameIdx = headers.findIndex(x => ['name','full name','participant','participant name'].includes(x))
    const hasHeader = nameIdx >= 0
    const data = hasHeader ? rows.slice(1) : rows
    const ni = hasHeader ? nameIdx : 0
    const ei = hasHeader ? headers.findIndex(x => x === 'email') : 1
    const xi = hasHeader ? headers.findIndex(x => ['exclusions','cannot draw','avoid'].includes(x)) : 2
    const incoming = data.map(r => ({
      ...blank(),
      name: String(r[ni] || '').trim(),
      email: ei >= 0 ? String(r[ei] || '').trim() : '',
      exclusions: xi >= 0 ? String(r[xi] || '').split(/[;|]/).map(s => s.trim()).filter(Boolean) : []
    })).filter(p => p.name)
    const seen = new Set(participants.map(p => p.name.toLowerCase()))
    const unique = incoming.filter(p => { const k = p.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true })
    if (!unique.length) return notify('No new unique names were found.', 'error')
    setParticipants(prev => [...prev, ...unique]); notify(`Imported ${unique.length} participant(s). Duplicate names were skipped.`)
  }
  async function handleFile(e) {
    const file = e.target.files?.[0]; if (!file) return
    try {
      if (/\.xlsx?$/i.test(file.name)) {
        if (!window.XLSX) throw new Error('Excel import library is still loading. Try again in a moment, or save the file as CSV.')
        const buffer = await file.arrayBuffer()
        const workbook = window.XLSX.read(buffer, { type: 'array' })
        const sheet = workbook.Sheets[workbook.SheetNames[0]]
        importRows(window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }))
      } else importRows(parseCsv(await file.text()))
    } catch (err) { notify(err.message, 'error') }
    e.target.value = ''
  }
  function importPaste() {
    const rows = parseCsv(paste.replace(/\t/g, ','))
    importRows(rows); setPaste('')
  }
  async function saveParticipants() {
    setLoading(true)
    try {
      const data = await api(`/events/${event.id}/participants`, {
        method: 'PUT', headers: { 'x-admin-key': adminKey },
        body: JSON.stringify({ participants })
      })
      setParticipants(data.participants); setAssignments([]); setLinks([])
      await refresh(); notify('Participant list saved securely to your Cloudflare database.')
    } catch (e) { notify(e.message, 'error') } finally { setLoading(false) }
  }
  async function runDraw() {
    if (participants.length < 2) return notify('Add at least two participants.', 'error')
    if (!confirm(`Create the Secret Santa draw for ${participants.length} participants? Each person will be assigned one different recipient.`)) return
    setLoading(true)
    try {
      // Save the latest edits first.
      await api(`/events/${event.id}/participants`, { method: 'PUT', headers: { 'x-admin-key': adminKey }, body: JSON.stringify({ participants }) })
      const data = await api(`/events/${event.id}/draw`, { method: 'POST', headers: { 'x-admin-key': adminKey }, body: '{}' })
      setLinks(data.links)
      localStorage.setItem(`wg-links-${event.id}`, JSON.stringify(data.links))
      await refresh(); setTab('draw')
      notify('The draw is complete. Copy and send each person their private reveal link.')
    } catch (e) { notify(e.message, 'error') } finally { setLoading(false) }
  }
  async function resetDraw() {
    if (!confirm('Reset this draw? All existing private reveal links will stop working.')) return
    setLoading(true)
    try { await api(`/events/${event.id}/draw`, { method: 'DELETE', headers: { 'x-admin-key': adminKey } }); setLinks([]); localStorage.removeItem(`wg-links-${event.id}`); await refresh(); notify('Draw reset. You can edit participants and draw again.') }
    catch (e) { notify(e.message, 'error') } finally { setLoading(false) }
  }
  async function loadReveal(token) {
    if (!token) return
    setLoading(true); setRevealed(false)
    try { const data = await api(`/reveal/${encodeURIComponent(token)}`); setReveal(data); setRevealed(true) }
    catch (e) { setReveal({ error: e.message }); setRevealed(true) }
    finally { setLoading(false) }
  }
  function copy(text) {
    navigator.clipboard?.writeText(text).then(() => notify('Copied to clipboard.')).catch(() => notify('Clipboard access was blocked by your browser.', 'error'))
  }
  const filtered = useMemo(() => participants.filter(p => p.name.toLowerCase().includes(query.toLowerCase()) || p.email.toLowerCase().includes(query.toLowerCase())), [participants, query])
  const revealUrl = token => `${location.origin}${location.pathname}?reveal=${token}`
  const drawn = Boolean(event?.drawnAt || assignments.length)

  return <div className="app">
    <header className="topbar"><div className="brand"><span className="brand-mark"><Snowflake size={19}/></span> Winter Giving</div><span className="top-note">A considered kind of Christmas</span></header>
    <main>
      <section className="hero"><div><div className="eyebrow">THE ANNUAL GIFT EXCHANGE</div><h1>A little mystery.<br/>A lot of meaning.</h1><p>Organise your Secret Santa, make a fair draw, and share private reveal links with every participant.</p></div><div className="hero-art"><Gift size={74} strokeWidth={1.1}/><span>Give with intention</span></div></section>
      {banner.text && <div className={`banner ${banner.type}`}>{banner.text}</div>}
      {event && <div className="stats">
        <div className="stat"><strong>{participants.length}</strong><span>Participants</span></div>
        <div className="stat"><strong>{assignments.length}</strong><span>Assignments</span></div>
        <div className="stat"><strong>{drawn ? 'Complete' : 'Not drawn'}</strong><span>Draw status</span></div>
      </div>}
      <nav className="tabs">
        <button className={tab==='people'?'active':''} onClick={()=>setTab('people')}><Users size={16}/> Participants</button>
        <button className={tab==='draw'?'active':''} onClick={()=>setTab('draw')}><Shuffle size={16}/> Draw &amp; results</button>
        <button className={tab==='reveal'?'active':''} onClick={()=>setTab('reveal')}><Gift size={16}/> My reveal</button>
      </nav>

      {!event && tab !== 'reveal' && <section className="card setup-card">
        <div className="section-head"><div><div className="eyebrow">GET STARTED</div><h2>Create your exchange</h2><p className="muted">This creates an online event. Your participant list and draw are stored in Cloudflare D1.</p></div><LockKeyhole size={30}/></div>
        <form onSubmit={createEvent}><label>Exchange name</label><input value={eventName} onChange={e=>setEventName(e.target.value)} maxLength="100" required/><button className="btn primary" disabled={loading}>{loading?'Creating…':'Create Secret Santa event'}</button></form>
        <p className="hint">The organiser key is saved in this browser. Keep access to this browser or securely save the key before clearing browser data.</p>
      </section>}

      {event && tab === 'people' && <section className="panel">
        <div className="grid two">
          <article className="card">
            <div className="section-head"><div><h2>{editing?'Edit participant':'Add a participant'}</h2><p className="muted">Names must be unique so assignments are clear.</p></div><Users/></div>
            <form onSubmit={saveForm}>
              <label>Full name *</label><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Amara Nsubuga" required/>
              <label>Email (optional)</label><input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} placeholder="name@example.com"/>
              <label>Must not draw (optional)</label><input value={form.exclusions.join(', ')} onChange={e=>setForm({...form,exclusions:e.target.value.split(',').map(x=>x.trim()).filter(Boolean)})} placeholder="Names separated by commas"/>
              <p className="hint">Exclusions are mutual: if A excludes B, neither will be assigned to the other.</p>
              <div className="row"><button className="btn primary" type="submit">{editing?'Save participant':'Add participant'}</button>{editing&&<button type="button" className="btn secondary" onClick={()=>{setEditing(null);setForm(blank())}}>Cancel</button>}</div>
            </form>
          </article>
          <article className="card">
            <div className="section-head"><div><h2>Import participants</h2><p className="muted">Import CSV or Excel (.xlsx), or paste rows.</p></div><Upload/></div>
            <label>Choose a file</label><input className="file-input" type="file" accept=".csv,.xlsx,.xls" onChange={handleFile}/>
            <p className="hint">Expected columns: Name, Email, Exclusions. The first worksheet is used for Excel files. {xlsxReady?'Excel import is ready.':'Loading Excel support…'}</p>
            <label>Or paste spreadsheet rows</label><textarea value={paste} onChange={e=>setPaste(e.target.value)} placeholder={'Name,Email,Exclusions\\nAlex Morgan,alex@example.com,\\nAmara Nsubuga,amara@example.com,Alex Morgan'}/>
            <button className="btn secondary" onClick={importPaste} disabled={!paste.trim()}>Import pasted rows</button>
            <div className="row sample-row"><button className="btn secondary" onClick={addSample}>Load 36 sample participants</button><span className="hint">For testing only.</span></div>
          </article>
        </div>
        <div className="card list-card">
          <div className="list-head"><div><h2>Participant list</h2><p className="muted">{participants.length} people added</p></div><div className="row"><button className="btn secondary" onClick={()=>downloadCsv('secret-santa-participants.csv',[['Name','Email','Exclusions'],...participants.map(p=>[p.name,p.email,p.exclusions.join('; ')])])}><Download size={15}/> Export CSV</button></div></div>
          <div className="toolbar"><div className="searchbox"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search participants"/></div><span className="hint">Save changes before drawing.</span></div>
          <div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Exclusions</th><th>Actions</th></tr></thead><tbody>
            {filtered.map(p=><tr key={p.id}><td><strong>{p.name}</strong></td><td>{p.email||'—'}</td><td>{p.exclusions.join(', ')||'—'}</td><td><div className="row"><button className="icon-btn" title="Edit" onClick={()=>editPerson(p)}><Pencil size={15}/></button><button className="icon-btn danger-text" title="Remove" onClick={()=>removePerson(p.id)}><Trash2 size={15}/></button></div></td></tr>)}
            {!filtered.length&&<tr><td colSpan="4" className="empty">No participants to show.</td></tr>}
          </tbody></table></div>
          <div className="save-row"><button className="btn primary" onClick={saveParticipants} disabled={loading||drawn}>{loading?'Saving…':'Save participant list'}</button><span className="hint">{drawn?'Reset the draw before changing the list.':'Changes are local until saved.'}</span></div>
        </div>
      </section>}

      {event && tab === 'draw' && <section className="panel">
        <div className="card draw-card">
          <div className="section-head"><div><div className="eyebrow">THE MOMENT OF MYSTERY</div><h2>Draw &amp; private reveals</h2><p className="muted">Each person is assigned one recipient. Nobody draws themselves, and every recipient is unique.</p></div><Shuffle size={32}/></div>
          {!drawn ? <><div className="callout"><strong>Before you draw</strong><p>Check the participant list, spellings and exclusions. The draw is generated once and saved to the online database.</p></div><button className="btn primary" onClick={runDraw} disabled={loading||participants.length<2}><Shuffle size={16}/>{loading?'Drawing…':`Create draw for ${participants.length} participants`}</button></> :
            <><div className="success-line">✓ Draw complete — {assignments.length} assignments saved.</div><p className="muted">Copy each participant’s private link and send it to them individually. Do not share the organiser results publicly.</p>
            <div className="row result-actions"><button className="btn secondary" onClick={()=>downloadCsv('secret-santa-organiser-results.csv',[['Giver','Recipient'],...assignments.map(a=>[a.giver_name,a.recipient_name])])}><Download size={15}/> Export organiser results</button><button className="btn danger" onClick={resetDraw} disabled={loading}><RotateCcw size={15}/> Reset draw</button></div>
            <div className="private-warning">Organiser view: these results show everyone’s recipient. Keep this screen private.</div>
            <div className="table-wrap"><table><thead><tr><th>Participant</th><th>Assigned recipient</th><th>Private reveal link</th></tr></thead><tbody>
              {assignments.map(a=>{const l=links.find(x=>x.giverId===a.giver_id);return <tr key={a.giver_id}><td><strong>{a.giver_name}</strong></td><td>{a.recipient_name}</td><td>{l?<button className="btn secondary small" onClick={()=>copy(revealUrl(l.token))}><Copy size={13}/> Copy link</button>:<span className="hint">Link shown only after this draw session</span>}</td></tr>})}
            </tbody></table></div>
            {!links.length&&<p className="hint">For security, private tokens are only returned at the moment the draw is created. If you reload this page, the existing tokens cannot be retrieved. Reset and redraw to generate a new set of links.</p>}
            </>}
        </div>
      </section>}

      {tab === 'reveal' && <section className="card reveal-card">
        <div className="eyebrow">YOUR SECRET SANTA REVEAL</div><h2>Who are you giving to?</h2><p className="muted">Open the personal link sent to you by the organiser, or paste its reveal code below.</p>
        <form onSubmit={e=>{e.preventDefault();loadReveal(tokenInput.trim())}}><label>Reveal code</label><input value={tokenInput} onChange={e=>setTokenInput(e.target.value)} placeholder="Paste your private reveal code" required/><button className="btn primary" disabled={loading}>{loading?'Opening…':'Reveal my recipient'}</button></form>
        {revealed&&<div className={`reveal-result ${reveal?.error?'error':''}`}>{reveal?.error?<p>{reveal.error}</p>:<><div className="gift-icon"><Gift size={58}/></div><p className="muted">{reveal.event_name}</p><p>You are Secret Santa for</p><div className="recipient-name">{reveal.recipient_name}</div><p className="muted">Keep it a secret. Make their day special.</p></>}</div>}
      </section>}
      {event && <div className="organiser-foot"><span>Managing: <strong>{event.name}</strong> · Event ID {event.id}</span><button onClick={logout}>Sign out on this device</button></div>}
      <footer>WINTER GIVING · MAKE THE SEASON MEANINGFUL</footer>
    </main>
  </div>
}

createRoot(document.getElementById('root')).render(<App />)
