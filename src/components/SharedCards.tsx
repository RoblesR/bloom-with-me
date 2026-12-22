import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '../lib/auth/Session'
import { isCreator } from '../lib/board/creator'
import { compressImage } from '../lib/board/compressImage'
import { getPhoto } from '../lib/board/photos'
import { getCardAnimation } from '../lib/board/cardMedia'
import { phrasePhotoKey } from '../lib/board/plan'
import { builtInDefinition, getCustomDefinition } from '../lib/cards/definitions'
import { translate } from '../lib/i18n/translations'
import { wordPictureKeys } from './WordPicture'
import { wordAnimationKeys } from './CelebrationAnimation'
import {
  SHARED_CATEGORIES, cleanSharedWord, getSharedCardsBackend, refreshSharedCards, sharedCardProblem, useSharedCards,
  type SharedCard, type SharedCardFiles, type SharedCardInput, type SharedCategory,
} from '../lib/shared/sharedCards'
import { foodGroupOf } from '../lib/board/foodGroups'
import { AvatarSignChip } from './AvatarSoon'
import { FlipCard } from './FlipCard'
import { WordPicture } from './WordPicture'
import { sayPhrase } from '../lib/i18n/say'
import { LIBRARY_GROUPS, mergeLibrary, type LibraryEntry, type LibraryGroupId } from '../lib/shared/library'

/** Only the Bloom creator account sees shared-library controls (the database refuses everyone else anyway). */
export function useIsCreator() { return isCreator(useSession().parent) }

interface Draft { input: SharedCardInput; files: SharedCardFiles; existing?: SharedCard }

/** Collect a finished card's parts from this family's data: definition, Spanish name, photo, celebration animation. */
export async function draftFromCard(word: string): Promise<Draft> {
  const w = cleanSharedWord(word)
  let photo: Blob | null = null
  for (const k of [phrasePhotoKey(w), ...wordPictureKeys(w)]) { photo = photo ?? ((await getPhoto(k)) ?? null) }
  let animation: Blob | null = null
  for (const k of wordAnimationKeys(w)) { const a = await getCardAnimation(k); if (a && !animation) animation = a.blob.type ? a.blob : a.blob.slice(0, a.blob.size, a.type) }
  const definition = (await getCustomDefinition(w))?.trim() || builtInDefinition(w) || ''
  const g = foodGroupOf(w)
  return { input: { word: w, es: translate(w.toLowerCase(), 'es') ?? undefined, definition, category: (g ?? 'other') as SharedCategory, published: true }, files: { photo, animation } }
}

/** "Publish to shared library" on a finished card. Creator only. */
export function PublishToSharedButton({ word }: { word: string }) {
  const creator = useIsCreator()
  const [draft, setDraft] = useState<Draft | null>(null)
  const cards = useSharedCards()
  if (!creator || !getSharedCardsBackend()) return null
  const existing = cards.find((c) => c.word === cleanSharedWord(word))
  return (
    <>
      <button type="button" className="btn small" data-testid="publish-shared" onClick={async () => { const d = await draftFromCard(word); setDraft(existing ? { ...d, existing, input: { ...d.input, es: existing.es ?? d.input.es, definition: existing.definition || d.input.definition, category: existing.category } } : d) }}>
        {existing ? (existing.published ? '📚 Update in shared library' : '📚 Publish to shared library (draft saved)') : '📚 Publish to shared library'}
      </button>
      {draft && <SharedCardDialog draft={draft} onClose={() => setDraft(null)} />}
    </>
  )
}

/** List view: which media a shared card already has, in the same "✓ ..." style as the Edit dialog. Nothing is shown for media the card lacks. */
export function MediaChecks({ photo, clip }: { photo: boolean; clip: boolean }) {
  if (!photo && !clip) return null
  return (
    <span className="row media-checks" style={{ gap: '.6rem', flexWrap: 'wrap' }} data-testid="media-checks">
      {photo && <span className="file-pick-status" role="img" aria-label="Photo added" data-testid="check-photo">✓ Photo added</span>}
      {clip && <span className="file-pick-status" role="img" aria-label="Video clip added" data-testid="check-clip">✓ Video clip added</span>}
    </span>
  )
}

/** Clear app-drawn line under a file picker: the picked file's name, or that the card already has this saved. */
function FilePickStatus({ kind, picked, name, saved, full }: { kind: 'photo' | 'clip'; picked: boolean; name?: string; saved: boolean; full?: boolean }) {
  const text = picked ? (name ? '✓ Selected: ' + name : '✓ ' + (kind === 'photo' ? 'Photo' : 'Clip') + ' selected') : saved ? '✓ ' + (kind === 'photo' ? 'Photo' : 'Clip') + ' saved' : ''
  if (!text) return null
  return <span className={full ? 'file-pick-status full' : 'file-pick-status'} role="status" data-testid={'file-status-' + kind}>{text}</span>
}

/** Creator form, shown as a fixed scrollable overlay (.clip-dialog-backdrop). It used to use .modal-backdrop/.modal, which have no CSS, so it rendered inline at the very bottom of the page, below the whole card list. Fields: word, Spanish, definition (required to publish), category, photo, animation, optional REAL sign clip. */
export function SharedCardDialog({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const [input, setInput] = useState<SharedCardInput>(draft.input)
  const [files, setFiles] = useState<SharedCardFiles>(draft.files)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const photo = useRef<HTMLInputElement>(null)
  // Names of files picked in this dialog, shown under each picker so the choice is visible (the native Android file input often hides it).
  const nameOf = (b?: Blob | null) => (b && 'name' in b && typeof (b as File).name === 'string' ? (b as File).name : '')
  const [picked, setPicked] = useState<{ photo?: string; animation?: string; signClip?: string }>(() => ({ photo: nameOf(draft.files.photo), animation: nameOf(draft.files.animation), signClip: nameOf(draft.files.signClip) }))
  const set = (p: Partial<SharedCardInput>) => setInput((i) => ({ ...i, ...p }))
  const save = async (published: boolean) => {
    const next = { ...input, published, id: draft.existing?.id }
    const problem = sharedCardProblem(next, files, draft.existing)
    if (problem) { setError(problem); return }
    setBusy(true)
    try { await getSharedCardsBackend()!.save(next, files); await refreshSharedCards(); onClose() } catch (e) { setError(e instanceof Error ? e.message : 'That did not work.') } finally { setBusy(false) }
  }
  return (
    <div className="clip-dialog-backdrop">
      <div className="clip-dialog card stack" role="dialog" aria-modal="true" aria-labelledby="sc-h" data-testid="shared-card-dialog" style={{ maxWidth: 520 }}>
        <h2 id="sc-h" style={{ margin: 0 }}>Shared library card</h2>
        <p className="muted small-print" style={{ margin: 0 }}>Published cards show for every family: flashcards, the Talk board (Food group) and the daily words.</p>
        <label>Word (English)<input value={input.word} onChange={(e) => set({ word: e.target.value })} aria-label="Shared word" /></label>
        <label>Spanish name<input value={input.es ?? ''} onChange={(e) => set({ es: e.target.value })} aria-label="Spanish name" /></label>
        <label>Definition (required to publish)<textarea value={input.definition} maxLength={400} onChange={(e) => set({ definition: e.target.value })} aria-label="Definition" /></label>
        <label>Group
          <select value={input.category} onChange={(e) => set({ category: e.target.value as SharedCategory })} aria-label="Group">
            {SHARED_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <div className="row" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn small secondary" onClick={() => photo.current?.click()}>{files.photo || draft.existing?.photoPath ? 'Change photo' : 'Add photo'}</button>
          {(files.photo || draft.existing?.photoPath) && <span className="badge">Photo ✓</span>}
          {(files.animation || draft.existing?.animationPath) && <span className="badge">Animation ✓</span>}
          <FilePickStatus kind="photo" full picked={!!files.photo} name={picked.photo} saved={!!draft.existing?.photoPath} />
          <input ref={photo} type="file" accept="image/*" hidden aria-label="Shared photo" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (!f) return
            try { const b = f.type === 'image/gif' ? f : await compressImage(f); setFiles((x) => ({ ...x, photo: b })); setPicked((p) => ({ ...p, photo: f.name })) } catch { setError('That picture could not be used.') }
          }} />
        </div>
        <label>Celebration animation (mp4, webm or gif)
          <input type="file" accept="video/mp4,video/webm,image/gif" aria-label="Shared animation" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFiles((x) => ({ ...x, animation: f })); setPicked((p) => ({ ...p, animation: f.name })) } }} />
          <FilePickStatus kind="clip" picked={!!files.animation} name={picked.animation} saved={!!draft.existing?.animationPath} />
        </label>
        <details>
          <summary>Sign clip (optional, real signer recordings only)</summary>
          <div className="stack">
            <label>Clip<input type="file" accept="video/mp4,video/webm" aria-label="Shared sign clip" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFiles((x) => ({ ...x, signClip: f })); setPicked((p) => ({ ...p, signClip: f.name })) } }} />
              <FilePickStatus kind="clip" picked={!!files.signClip} name={picked.signClip} saved={!!draft.existing?.signClipPath} />
            </label>
            <label>Signer’s name<input value={input.signSigner ?? ''} onChange={(e) => set({ signSigner: e.target.value })} aria-label="Signer name" /></label>
            <label>Release / license<input value={input.signLicense ?? ''} onChange={(e) => set({ signLicense: e.target.value })} aria-label="Release or license" placeholder="Bloom talent release v1" /></label>
            <label className="row"><input type="checkbox" checked={!!input.signVerified} onChange={(e) => set({ signVerified: e.target.checked })} /> A Deaf reviewer checked this clip</label>
          </div>
        </details>
        {error && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700, margin: 0 }}>{error}</p>}
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn" disabled={busy} onClick={() => save(true)}>Publish</button>
          <button type="button" className="btn secondary" disabled={busy} onClick={() => save(false)}>Save as draft</button>
          <button type="button" className="btn secondary" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  )
}

/** Build the dialog draft for a card: an existing shared_cards row, or a built-in card that has no row yet (saving creates the row). */
export function draftForEntry(e: LibraryEntry): Draft {
  if (e.row) { const c = e.row; return { existing: c, input: { id: c.id, word: c.word, es: c.es, definition: c.definition, category: c.category, published: c.published, signSigner: c.signSigner, signLicense: c.signLicense, signVerified: c.signVerified }, files: {} } }
  return { input: { word: e.word, es: e.es, definition: e.definition, category: e.category, published: true }, files: {} }
}

type MediaFilter = 'all' | 'no-photo' | 'no-clip' | 'has-media'


/** The word a library card is shown and spoken as: ABC pairs keep their mixed case ("Aa"), everything else its shared word. */
const browseWord = (e: LibraryEntry) => (e.group === 'letters' ? e.display.replace(/\s+/g, '') : e.word)

/**
 * Read-only Flashcard Library for everyone who is not the Bloom creator (signed in or not), per Ricardo (Dec 21, 2026).
 * Cards are grouped by section; tapping a card says its name and opens it big, and the ↻ Flip button turns it over to its definition.
 * No upload, edit, publish or delete controls are shown here.
 */
export function FlashcardLibraryBrowse() {
  const cards = useSharedCards()
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState<'all' | LibraryGroupId>('all')
  const [open, setOpen] = useState<LibraryEntry | null>(null)
  useEffect(() => { void refreshSharedCards() }, [])
  const entries = useMemo(() => mergeLibrary(cards.filter((c) => c.published)), [cards])
  const q = search.trim().toLowerCase()
  const shown = entries.filter((e) => (group === 'all' || e.group === group) && (!q || e.display.toLowerCase().includes(q) || e.word.toLowerCase().includes(q) || (e.es ?? '').toLowerCase().includes(q)))
  const countIn = (g: LibraryGroupId) => entries.filter((e) => e.group === g).length
  return (
    <div className="stack" data-testid="flashcard-library-browse">
      <h1 style={{ margin: 0 }}>🗂️ Flashcard Library</h1>
      <p className="muted" style={{ margin: 0 }} data-testid="browse-summary">{entries.length} flashcards. Tap a card to hear its name, or tap ↻ Flip to see and hear what it means.</p>
      <div className="row" style={{ flexWrap: 'wrap', alignItems: 'flex-end' }} role="search">
        <label>Search<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search cards" placeholder="dog, apple, seven…" /></label>
        <label>Group
          <select value={group} onChange={(e) => setGroup(e.target.value as 'all' | LibraryGroupId)} aria-label="Show group">
            <option value="all">All groups ({entries.length})</option>
            {LIBRARY_GROUPS.filter((g) => countIn(g.id) > 0).map((g) => <option key={g.id} value={g.id}>{g.label} ({countIn(g.id)})</option>)}
          </select>
        </label>
      </div>
      {shown.length === 0 && <p className="muted" data-testid="library-empty">No cards match.</p>}
      {LIBRARY_GROUPS.filter((g) => shown.some((e) => e.group === g.id)).map((g) => (
        <section key={g.id} className="stack" aria-label={g.label} data-testid={'library-group-' + g.id} style={{ gap: '.5rem' }}>
          <h2 style={{ margin: 0 }}>{g.label} <span className="muted">({shown.filter((e) => e.group === g.id).length})</span></h2>
          <ul className="library-browse-grid" style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '.8rem' }}>
            {shown.filter((e) => e.group === g.id).map((e) => {
              const w = browseWord(e)
              return (
                <li key={e.word + e.display} data-testid="library-browse-card" style={{ minWidth: 0 }}>
                  <FlipCard text={w} className="flip-word-card">
                    <button type="button" className="library-browse-front" aria-label={"Open the " + e.display + " card"} onClick={() => { sayPhrase(e.display, 'both'); setOpen(e) }}
                      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '.3rem', width: '100%', aspectRatio: '1 / 1', padding: '.4rem', border: 0, background: 'transparent', cursor: 'pointer', overflow: 'hidden' }}>
                      <WordPicture word={w} size={160} />
                    </button>
                  </FlipCard>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {open && (
        <div className="clip-dialog-backdrop" onClick={(ev) => { if (ev.target === ev.currentTarget) setOpen(null) }}>
          <div className="clip-dialog card stack" role="dialog" aria-modal="true" aria-label={open.display + " flashcard"} data-testid="library-card-dialog" style={{ maxWidth: 420, alignItems: 'center' }}>
            <div style={{ width: 'min(80vw, 340px)', aspectRatio: '1 / 1' }}>
              <FlipCard text={browseWord(open)} className="flip-word-card">
                <button type="button" className="library-browse-front" aria-label={"Say " + open.display} onClick={() => sayPhrase(open.display, 'both')}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', padding: 0, border: 0, background: 'transparent', cursor: 'pointer', overflow: 'hidden' }}>
                  <WordPicture word={browseWord(open)} size={320} />
                </button>
              </FlipCard>
            </div>
            <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
              <Link className="btn" to={'/trace?word=' + encodeURIComponent(browseWord(open))}>✍️ Trace &amp; sign {open.display}</Link>
              <button type="button" className="btn secondary" onClick={() => setOpen(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Creator page: the WHOLE card library (built-in cards and shared_cards rows) with search and filters. Every card opens the same Edit dialog (photo + clip). Rows also get publish/unpublish and delete. */
export function SharedLibraryPage() {
  const creator = useIsCreator()
  const cards = useSharedCards()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState<'all' | LibraryGroupId>('all')
  const [media, setMedia] = useState<MediaFilter>('all')
  useEffect(() => { void refreshSharedCards() }, [])
  const entries = useMemo(() => mergeLibrary(cards), [cards])
  // Everyone else (families, kids, signed-out visitors) gets the read-only Flashcard Library: browse, tap and flip.
  if (!creator) return <FlashcardLibraryBrowse />
  const be = getSharedCardsBackend()
  const act = async (fn: () => Promise<void>) => { try { await fn(); await refreshSharedCards(); setError('') } catch (e) { setError(e instanceof Error ? e.message : 'That did not work.') } }
  const q = search.trim().toLowerCase()
  const shown = entries.filter((e) => {
    if (group !== 'all' && e.group !== group) return false
    if (q && !(e.display.toLowerCase().includes(q) || e.word.toLowerCase().includes(q) || (e.es ?? '').toLowerCase().includes(q))) return false
    const hasPhoto = !!e.row?.photoPath, hasClip = !!e.row?.animationPath
    if (media === 'no-photo') return !hasPhoto
    if (media === 'no-clip') return !hasClip
    if (media === 'has-media') return hasPhoto || hasClip
    return true
  })
  const countIn = (g: LibraryGroupId) => entries.filter((e) => e.group === g).length
  const withPhoto = entries.filter((e) => e.row?.photoPath).length
  const withClip = entries.filter((e) => e.row?.animationPath).length
  return (
    <div className="stack" data-testid="shared-library">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <h1 style={{ margin: 0 }}>Shared cards library</h1>
        <button type="button" className="btn" disabled={!be} onClick={() => setDraft({ input: { word: '', definition: '', category: 'fruits', published: true }, files: {} })}>＋ New shared card</button>
      </div>
      {!be && <p className="notice">Sign in to the cloud to manage shared cards.</p>}
      <p className="muted" style={{ margin: 0 }} data-testid="library-summary">{entries.length} cards in the library · {withPhoto} with a photo · {withClip} with a video clip. Every card can get a photo and a clip: tap Edit.</p>
      <div className="row" style={{ flexWrap: 'wrap', alignItems: 'flex-end' }} role="search">
        <label>Search<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search cards" placeholder="water, dog, seven…" /></label>
        <label>Group
          <select value={group} onChange={(e) => setGroup(e.target.value as 'all' | LibraryGroupId)} aria-label="Show group">
            <option value="all">All groups ({entries.length})</option>
            {LIBRARY_GROUPS.filter((g) => countIn(g.id) > 0).map((g) => <option key={g.id} value={g.id}>{g.label} ({countIn(g.id)})</option>)}
          </select>
        </label>
        <label>Show
          <select value={media} onChange={(e) => setMedia(e.target.value as MediaFilter)} aria-label="Show cards">
            <option value="all">All cards</option><option value="no-photo">Missing a photo</option><option value="no-clip">Missing a video clip</option><option value="has-media">Has a photo or clip</option>
          </select>
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {shown.length === 0 && <p className="muted" data-testid="library-empty">No cards match.</p>}
      {LIBRARY_GROUPS.filter((g) => shown.some((e) => e.group === g.id)).map((g) => (
        <section key={g.id} className="stack" aria-label={g.label} data-testid={'library-group-' + g.id} style={{ gap: '.5rem' }}>
          <h2 style={{ margin: 0 }}>{g.label} <span className="muted">({shown.filter((e) => e.group === g.id).length})</span></h2>
          <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {shown.filter((e) => e.group === g.id).map((e) => {
              const c = e.row
              const edit = <button type="button" className="btn small secondary" onClick={() => setDraft(draftForEntry(e))}>Edit<span className="sr-only"> {e.display}</span></button>
              if (!c) return (
                <li key={e.word + e.display} className="card row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }} data-testid="library-row" data-blocked={e.blocked ? 'true' : undefined}>
                  <span><strong>{e.display}</strong>{e.es ? ` · ${e.es}` : ''} · <span className="badge">{e.blocked ? 'Needs a database change' : 'Built-in · no photo or clip yet'}</span>{e.blocked && <span className="muted small-print" style={{ display: 'block' }}>{e.blocked}</span>}</span>
                  {!e.blocked && <AvatarSignChip word={e.display} />}
                  {!e.blocked && <span className="row" style={{ gap: '.3rem' }}>{edit}</span>}
                </li>
              )
              return (
                <li key={c.id} className="card row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }} data-testid="shared-row">
                  <span><strong>{e.display}</strong>{c.es ? ` · ${c.es}` : ''} · {SHARED_CATEGORIES.find((x) => x.id === c.category)?.label} · <span className="badge">{c.published ? 'Published' : 'Draft'}</span></span>
                  <MediaChecks photo={!!c.photoPath} clip={!!c.animationPath} />
                  {!c.signClipPath && <AvatarSignChip word={c.word} />}
                  <span className="row" style={{ gap: '.3rem' }}>
                    {edit}
                    <button type="button" className="btn small secondary" onClick={() => act(() => be!.setPublished(c.id, !c.published))}>{c.published ? 'Unpublish' : 'Publish'}<span className="sr-only"> {c.word}</span></button>
                    <button type="button" className="btn small secondary" onClick={() => { if (window.confirm(`Delete the shared card “${c.word.toLowerCase()}” for every family?`)) void act(() => be!.remove(c.id)) }}>Delete<span className="sr-only"> {c.word}</span></button>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {draft && <SharedCardDialog draft={draft} onClose={() => setDraft(null)} />}
    </div>
  )
}
