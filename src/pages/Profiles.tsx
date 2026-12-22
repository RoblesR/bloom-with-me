import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSession } from '../lib/auth/Session'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { addChild, dayPart, listChildren, removeChild, updateChild } from '../lib/profile/children'
import type { ChildProfile, ChildSex } from '../lib/profile/types'
import { Pictogram } from '../components/Pictogram'
import { restroomPictogram } from '../lib/board/concepts'
import { sayLine } from '../lib/i18n/say'
import { applyHomeDefault } from '../lib/i18n/langPrefs'
import { LANGUAGES, LANG_CODES, isLangCode, type LangCode } from '../lib/i18n/languages'

/** Home languages: up to two, primary first. They become the suggested spoken-language pair. */
function HomeLanguages({ value, onChange, idPrefix }: { value: LangCode[]; onChange: (v: LangCode[]) => void; idPrefix: string }) {
  const set = (i: number, v: string) => {
    const next = [...value]
    if (isLangCode(v)) next[i] = v; else next.splice(i, 1)
    onChange([...new Set(next.filter(Boolean))].slice(0, 2))
  }
  return (
    <div className="row">
      <label htmlFor={`${idPrefix}-l1`}>Home language<select id={`${idPrefix}-l1`} value={value[0] ?? 'en'} onChange={(e) => set(0, e.target.value)}>
        {LANG_CODES.map((l) => <option key={l} value={l}>{LANGUAGES[l].nativeName}</option>)}
      </select></label>
      <label htmlFor={`${idPrefix}-l2`}>Second home language<select id={`${idPrefix}-l2`} value={value[1] ?? ''} onChange={(e) => set(1, e.target.value)}>
        <option value="">None</option>
        {LANG_CODES.filter((l) => l !== (value[0] ?? 'en')).map((l) => <option key={l} value={l}>{LANGUAGES[l].nativeName}</option>)}
      </select></label>
    </div>
  )
}
import { ClassroomJoin } from '../components/classroom/ClassroomJoin'
import { cloudConfigured } from '../lib/cloud/cloud'
import { useT } from '../lib/i18n/ui'
import { AslNotice } from '../components/AslNotice'
import { ParentPhotosEditor } from '../components/ParentPhotosEditor'
import { removeParentPhotos } from '../lib/cards/parentPhotos'

function ChildPhoto({ child }: { child: ChildProfile }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!child.photo) return
    const u = URL.createObjectURL(child.photo); setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [child.photo])
  return url
    ? <img src={url} alt="" width={120} height={120} style={{ borderRadius: '50%', objectFit: 'cover' }} />
    : <span className="avatar" aria-hidden="true">{child.name.slice(0, 1).toUpperCase()}</span>
}

export function Profiles() {
  const t = useT()
  const { parent } = useSession()
  const { child: current, setChild } = useCurrentChild()
  const navigate = useNavigate()
  const [children, setChildren] = useState<ChildProfile[]>([])
  const [name, setName] = useState('')
  const [sex, setSex] = useState<ChildSex>('unspecified')
  const [photo, setPhoto] = useState<File | null>(null)
  const [home, setHome] = useState<LangCode[]>(['en'])
  const [editing, setEditing] = useState(false)

  const refresh = useCallback(async () => { if (parent) setChildren(await listChildren(parent.id)) }, [parent])
  useEffect(() => { refresh() }, [refresh])

  if (!parent) return <div className="card stack"><h1>Who's here?</h1><p>A grown-up needs to sign in first.</p><Link className="btn" to="/login">Sign in</Link></div>

  const pick = (c: ChildProfile) => {
    setChild(c)
    localStorage.setItem('bloom:childId', c.id)
    applyHomeDefault(c.homeLanguages)
    sayLine((s) => s.greeting(dayPart(), c.name))
    navigate('/board')
  }

  return (
    <div className="stack">
      <h1>Who's here?</h1>
      <div className="grid">
        {children.map((c) => (
          <div key={c.id} className="stack" style={{ gap: '.3rem' }}>
            <button type="button" className="choice-btn" onClick={() => pick(c)} aria-pressed={current?.id === c.id} aria-label={`I'm ${c.name}`}>
              <ChildPhoto child={c} />
              <span className="choice-label">{c.name}</span>
            </button>
            <ParentPhotosEditor child={c} />
            {editing && (
              <>
                <fieldset className="stack" style={{ border: 'none', padding: 0 }}>
                  <legend style={{ fontWeight: 700 }}>{t('Restroom sign to show')}</legend>
                  <div className="row" role="radiogroup" aria-label={`${t('Restroom sign to show')}: ${c.name}`}>
                    {(['boy', 'girl', 'unspecified'] as ChildSex[]).map((s) => (
                      <button key={s} type="button" role="radio" aria-checked={c.sex === s} className={`btn small ${c.sex === s ? '' : 'secondary'}`}
                        onClick={async () => { const u = { ...c, sex: s }; await updateChild(u); if (current?.id === c.id) setChild(u); refresh() }}>
                        {s === 'boy' ? t('Boy') : s === 'girl' ? t('Girl') : t('Not set (show both)')}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <HomeLanguages idPrefix={`home-${c.id}`} value={c.homeLanguages ?? ['en']}
                  onChange={async (v) => { const u = { ...c, homeLanguages: v }; await updateChild(u); if (current?.id === c.id) setChild(u); refresh() }} />
                <button className="btn small secondary" onClick={async () => { await removeChild(parent.id, c.id); await removeParentPhotos(c.id); refresh() }}>Remove {c.name}</button>
              </>
            )}
          </div>
        ))}
      </div>
      <button className="btn secondary" style={{ alignSelf: 'flex-start' }} onClick={() => setEditing((e) => !e)}>{editing ? 'Done editing' : 'Add or edit children'}</button>
      {editing && (
        <form className="card stack" onSubmit={async (e) => {
          e.preventDefault()
          await addChild(parent.id, { name, sex, photo: photo ?? undefined, homeLanguages: home })
          setName(''); setSex('unspecified'); setPhoto(null); setHome(['en']); refresh()
        }}>
          <h2>{t('Add a child')}</h2>
          <AslNotice />
          <label>First name<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
          <fieldset className="stack" style={{ border: 'none', padding: 0 }}>
            <legend style={{ fontWeight: 700 }}>{t('Restroom sign to show')}</legend>
            <p className="muted" style={{ margin: 0 }}>This picks the restroom picture so it matches the door your child will use. Learning that sign helps them go on their own.</p>
            <div className="row">
              {(['boy', 'girl', 'unspecified'] as ChildSex[]).map((s) => (
                <label key={s} className="choice-btn" style={{ cursor: 'pointer', borderColor: sex === s ? 'var(--forest)' : undefined }}>
                  <input type="radio" name="sex" value={s} checked={sex === s} onChange={() => setSex(s)} className="sr-only" />
                  <Pictogram id={restroomPictogram(s)} size={80} label="" />
                  <span>{s === 'boy' ? t('Boy') : s === 'girl' ? t('Girl') : t('Not set (show both)')}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="stack" style={{ border: 'none', padding: 0 }}>
            <legend style={{ fontWeight: 700 }}>Languages at home</legend>
            <p className="muted" style={{ margin: 0 }}>Bloom suggests these as the spoken languages (and their sign languages). You can still pick any combination in the top bar.</p>
            <HomeLanguages idPrefix="home-new" value={home} onChange={setHome} />
          </fieldset>
          <div className="row" role="group" aria-label="Child photo" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
            <span>Photo (optional, {cloudConfigured ? 'private to your family account' : 'stays on this device'})</span>
            <label className="btn small secondary">Take a photo
              <input type="file" accept="image/*" capture="environment" hidden aria-label="Take a photo of the child" onChange={(e) => { setPhoto(e.target.files?.[0] ?? null); e.target.value = '' }} />
            </label>
            <label className="btn small secondary">Choose a picture
              <input type="file" accept="image/*" hidden aria-label="Choose a picture of the child" onChange={(e) => { setPhoto(e.target.files?.[0] ?? null); e.target.value = '' }} />
            </label>
            {photo && <span className="muted small-print">Selected: {photo.name}</span>}
          </div>
          <button className="btn" type="submit">Add child</button>
        </form>
      )}
      <ClassroomJoin kids={children} />
    </div>
  )
}
