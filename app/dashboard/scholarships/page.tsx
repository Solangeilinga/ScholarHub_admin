'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import api, { scraperApi } from '@/lib/api'

type Tab = 'all' | 'pending'

function getScholarshipStatus(s: any): 'open' | 'expired' | 'undated' | 'inactive' {
  if (!s.isActive) return 'inactive'
  if (!s.deadline) return 'undated'
  const deadline = new Date(s.deadline)
  if (Number.isNaN(deadline.getTime())) return 'undated'
  deadline.setHours(23, 59, 59, 999)
  return deadline.getTime() >= Date.now() ? 'open' : 'expired'
}

function isScholarshipOpen(s: any): boolean {
  return getScholarshipStatus(s) === 'open'
}

function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) ||
        !url.hostname.includes('.') ||
        url.username || url.password ||
        url.hostname === 'localhost' ||
        url.hostname.endsWith('.localhost') ||
        url.hostname.endsWith('.local') ||
        /^\d{1,3}(\.\d{1,3}){3}$/.test(url.hostname)) {
      return null
    }
    return url.toString()
  } catch {
    return null
  }
}

export default function ScholarshipsPage() {
  const [tab, setTab] = useState<Tab>('all')
  const [scholarships, setScholarships] = useState<any[]>([])
  const [pending, setPending] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'expired' | 'undated' | 'inactive'>('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [levelFilter, setLevelFilter] = useState('all')
  const [countryFilter, setCountryFilter] = useState('all')
  const [selected, setSelected] = useState<string[]>([])
  const [pendingCount, setPendingCount] = useState(0)
  const [pendingPage, setPendingPage] = useState(1)
  const [pendingPages, setPendingPages] = useState(1)

  const openCount = scholarships.filter(isScholarshipOpen).length
  const expiredCount = scholarships.filter(s => getScholarshipStatus(s) === 'expired').length
  const undatedCount = scholarships.filter(s => getScholarshipStatus(s) === 'undated').length
  const inactiveCount = scholarships.filter(s => getScholarshipStatus(s) === 'inactive').length

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [allRes, pendingRes, statsRes] = await Promise.all([
        api.get('/admin/scholarships', { params: { limit: 100 } }),
        scraperApi.getPending({ page: pendingPage, limit: 50 }),
        scraperApi.getStats(),
      ])
      setScholarships(allRes.data.scholarships || [])
      setPending(pendingRes.data.scholarships || [])
      setPendingPages(Math.max(1, pendingRes.data.pagination?.pages || 1))
      setPendingCount(pendingRes.data.pagination?.total ?? statsRes.data.stats?.pending ?? 0)
    } finally {
      setLoading(false)
    }
  }, [pendingPage])

  useEffect(() => { loadAll() }, [loadAll])

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cette bourse ?')) return
    await api.delete(`/scholarships/${id}`)
    loadAll()
  }

const handleApprove = async (id: string) => {
  await scraperApi.approve(id)
  loadAll()
}

const handleReject = async (id: string) => {
  await scraperApi.reject(id)
  loadAll()
}

const handleApproveAll = async () => {
  if (!confirm(`Approuver les ${selected.length} bourses sélectionnées ?`)) return
  await scraperApi.approveAll(selected)
  setSelected([])
  loadAll()
}

const handleRunScraping = async () => {
  await scraperApi.run()
  alert('Scraping lancé ! Les résultats apparaîtront dans quelques minutes.')
}

  const toggleSelect = (id: string) => {
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  const availableTypes = [...new Set(scholarships.map(s => s.type).filter(Boolean))].sort()
  const availableLevels = [...new Set(scholarships.flatMap(s => Array.isArray(s.level) ? s.level : s.level ? [s.level] : []))].sort()
  const availableCountries = [...new Set(scholarships.flatMap(s => Array.isArray(s.countries) ? s.countries : s.countries ? [s.countries] : []))].sort()

  const filtered = scholarships.filter(s => {
    const matchesSearch = `${s.title || ''} ${s.provider || ''}`.toLowerCase().includes(search.toLowerCase())
    const open = isScholarshipOpen(s)
    const matchesStatus = statusFilter === 'all' ||
      (statusFilter === 'open' && open) ||
      (statusFilter === 'expired' && getScholarshipStatus(s) === 'expired') ||
      (statusFilter === 'undated' && getScholarshipStatus(s) === 'undated') ||
      (statusFilter === 'inactive' && getScholarshipStatus(s) === 'inactive')
    const levels = Array.isArray(s.level) ? s.level : s.level ? [s.level] : []
    const countries = Array.isArray(s.countries) ? s.countries : s.countries ? [s.countries] : []
    return matchesSearch && matchesStatus &&
      (typeFilter === 'all' || s.type === typeFilter) &&
      (levelFilter === 'all' || levels.includes(levelFilter)) &&
      (countryFilter === 'all' || countries.includes(countryFilter))
  })

  return (
    <div className="space-y-6 md:space-y-8">

      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 md:gap-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Bourses</h1>
          <p className="text-base md:text-lg text-slate-500 mt-1">{scholarships.length} bourses au total</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleRunScraping}
            className="bg-slate-100 text-slate-700 px-4 py-3 rounded-xl text-base font-semibold hover:bg-slate-200 transition whitespace-nowrap"
          >
            🔍 Scraper
          </button>
          <Link
            href="/dashboard/scholarships/new"
            className="bg-indigo-600 text-white px-4 py-3 md:px-5 rounded-xl text-base md:text-lg font-semibold hover:bg-indigo-700 transition whitespace-nowrap"
          >
            + Ajouter
          </Link>
        </div>
      </div>

      {/* Résumé des bourses : distinguer les bourses réellement accessibles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-green-50 border border-green-100 rounded-2xl p-4">
          <p className="text-2xl font-bold text-green-700">{openCount}</p>
          <p className="text-sm font-medium text-green-800 mt-1">Bourses ouvertes</p>
          <p className="text-xs text-green-700 mt-1">Actives avec une date limite non dépassée</p>
        </div>
        <div className="bg-amber-50 border border-amber-100 rounded-2xl p-4">
          <p className="text-2xl font-bold text-amber-700">{expiredCount}</p>
          <p className="text-sm font-medium text-amber-800 mt-1">Bourses expirées</p>
          <p className="text-xs text-amber-700 mt-1">Date limite renseignée et dépassée</p>
        </div>
        <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4">
          <p className="text-2xl font-bold text-blue-700">{undatedCount}</p>
          <p className="text-sm font-medium text-blue-800 mt-1">Date non renseignée</p>
          <p className="text-xs text-blue-700 mt-1">Bourses actives, date limite à vérifier</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
          <p className="text-2xl font-bold text-slate-700">{inactiveCount}</p>
          <p className="text-sm font-medium text-slate-800 mt-1">Bourses désactivées</p>
          <p className="text-xs text-slate-600 mt-1">Non publiées aux étudiants</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-100 p-1 rounded-xl w-fit">
        <button
          onClick={() => setTab('all')}
          className={`px-5 py-2.5 rounded-lg text-base font-medium transition ${tab === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Toutes ({scholarships.length})
        </button>
        <button
          onClick={() => setTab('pending')}
          className={`px-5 py-2.5 rounded-lg text-base font-medium transition flex items-center gap-2 ${tab === 'pending' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          En attente
          {pendingCount > 0 && (
            <span className="bg-amber-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
              {pendingCount}
            </span>
          )}
        </button>
      </div>

      {/* ── Tab Toutes ── */}
      {tab === 'all' && (
        <>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col md:flex-row gap-3">
              <input
                type="text"
                placeholder="Rechercher par titre ou fournisseur..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex-1 min-w-0 border border-slate-200 rounded-xl px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={() => { setSearch(''); setStatusFilter('all'); setTypeFilter('all'); setLevelFilter('all'); setCountryFilter('all') }}
                className="px-4 py-3 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50"
              >Réinitialiser les filtres</button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as typeof statusFilter)} className="w-full border border-slate-200 rounded-xl px-3 py-3 text-sm bg-white">
                <option value="all">Tous les statuts</option>
                <option value="open">Ouvertes</option>
                <option value="expired">Expirées</option>
                <option value="undated">Date non renseignée</option>
                <option value="inactive">Désactivées</option>
              </select>
              <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-3 text-sm bg-white">
                <option value="all">Tous les types</option>
                {availableTypes.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
              <select value={levelFilter} onChange={e => setLevelFilter(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-3 text-sm bg-white">
                <option value="all">Tous les niveaux</option>
                {availableLevels.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
              <select value={countryFilter} onChange={e => setCountryFilter(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-3 text-sm bg-white">
                <option value="all">Tous les pays</option>
                {availableCountries.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </div>
            <p className="text-sm text-slate-500">{filtered.length} bourse(s) affichée(s) sur {scholarships.length}</p>
          </div>

          {/* Desktop table */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-500 uppercase">Titre</th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-500 uppercase">Fournisseur</th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-500 uppercase">Deadline</th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-500 uppercase">Statut</th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={5} className="px-6 py-8 text-center text-slate-400 text-base">Chargement...</td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={5} className="px-6 py-8 text-center text-slate-400 text-base">Aucune bourse trouvée</td></tr>
                ) : filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 transition">
                    <td className="px-6 py-4">
                      <p className="text-base font-medium text-slate-900 truncate max-w-xs">{s.title}</p>
                      {s.source && <p className="text-xs text-slate-400 mt-0.5">🔍 Scrapé</p>}
                    </td>
                    <td className="px-6 py-4 text-base text-slate-500">{s.provider}</td>
                    <td className="px-6 py-4 text-base text-slate-500">
                      {s.deadline ? new Date(s.deadline).toLocaleDateString('fr-FR') : '-'}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1.5 rounded-lg text-sm font-medium ${getScholarshipStatus(s) === 'open' ? 'bg-green-100 text-green-700' : getScholarshipStatus(s) === 'expired' ? 'bg-amber-100 text-amber-800' : getScholarshipStatus(s) === 'undated' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                        {getScholarshipStatus(s) === 'open' ? 'Ouverte' : getScholarshipStatus(s) === 'expired' ? 'Expirée' : getScholarshipStatus(s) === 'undated' ? 'Date non renseignée' : 'Désactivée'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-4">
                        <Link href={`/dashboard/scholarships/${s.id}/edit`} className="text-base text-indigo-600 hover:text-indigo-800 font-medium">Modifier</Link>
                        <button onClick={() => handleDelete(s.id)} className="text-base text-red-500 hover:text-red-700 font-medium">Supprimer</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-4">
            {loading ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-400">Chargement...</div>
            ) : filtered.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-400">Aucune bourse trouvée</div>
            ) : filtered.map((s) => (
              <div key={s.id} className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold text-slate-900 leading-snug">{s.title}</p>
                    <p className="text-sm text-slate-500 mt-1">{s.provider}</p>
                  </div>
                  <span className={`shrink-0 px-3 py-1.5 rounded-lg text-sm font-medium ${getScholarshipStatus(s) === 'open' ? 'bg-green-100 text-green-700' : getScholarshipStatus(s) === 'expired' ? 'bg-amber-100 text-amber-800' : getScholarshipStatus(s) === 'undated' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                    {getScholarshipStatus(s) === 'open' ? 'Ouverte' : getScholarshipStatus(s) === 'expired' ? 'Expirée' : getScholarshipStatus(s) === 'undated' ? 'Date non renseignée' : 'Désactivée'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-400">📅 {s.deadline ? new Date(s.deadline).toLocaleDateString('fr-FR') : '-'}</p>
                  <div className="flex items-center gap-4">
                    <Link href={`/dashboard/scholarships/${s.id}/edit`} className="text-base text-indigo-600 font-medium">Modifier</Link>
                    <button onClick={() => handleDelete(s.id)} className="text-base text-red-500 font-medium">Supprimer</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ── Tab En attente ── */}
      {tab === 'pending' && (
        <div className="space-y-4">

          {/* Barre sélection multiple */}
          {selected.length > 0 && (
            <div className="flex items-center justify-between bg-indigo-50 border border-indigo-100 rounded-xl p-4">
              <p className="text-base text-indigo-700 font-medium">{selected.length} bourse(s) sélectionnée(s)</p>
              <button
                onClick={handleApproveAll}
                className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700 transition"
              >
                ✅ Approuver la sélection
              </button>
            </div>
          )}

          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400">Chargement...</div>
          ) : pending.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <p className="text-4xl mb-3">✅</p>
              <p className="text-lg font-semibold text-slate-900">Aucune bourse en attente</p>
              <p className="text-base text-slate-500 mt-1">Toutes les bourses scrapées ont été traitées</p>
              <button onClick={handleRunScraping} className="mt-4 bg-slate-100 text-slate-700 px-4 py-2 rounded-xl text-sm font-semibold hover:bg-slate-200 transition">
                🔍 Lancer un scraping
              </button>
            </div>
          ) : pending.map((s) => (
            <div
              key={s.id}
              className={`bg-white rounded-2xl border p-5 transition ${selected.includes(s.id) ? 'border-indigo-400 bg-indigo-50/30' : 'border-slate-200'}`}
            >
              <div className="flex items-start gap-3">
                {/* Checkbox */}
                <input
                  type="checkbox"
                  checked={selected.includes(s.id)}
                  onChange={() => toggleSelect(s.id)}
                  className="mt-1 w-4 h-4 accent-indigo-600 shrink-0 cursor-pointer"
                />

                <div className="flex-1 min-w-0">
                  {/* Titre + actions */}
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-slate-900">{s.title}</p>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="text-sm text-slate-500">{s.provider}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-sm text-slate-400">
                          📅 {s.deadline ? new Date(s.deadline).toLocaleDateString('fr-FR') : 'Non définie'}
                        </span>
                        {typeof s.confidenceScore === 'number' && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="text-sm font-medium text-amber-700">
                              Fiabilité : {Math.round(s.confidenceScore * 100)} %
                            </span>
                          </>
                        )}
                        {safeExternalUrl(s.link) && (
                          <>
                            <span className="text-slate-300">·</span>
                            <a href={safeExternalUrl(s.link) || undefined} target="_blank" rel="noopener noreferrer"
                              className="text-sm text-indigo-500 hover:underline">
                              🔗 Annonce originale
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Link href={`/dashboard/scholarships/${s.id}/edit`}
                        className="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-lg text-sm font-medium hover:bg-slate-200 transition">
                        ✏️ Modifier
                      </Link>
                      <button onClick={() => handleApprove(s.id)}
                        className="px-3 py-1.5 bg-green-100 text-green-700 rounded-lg text-sm font-semibold hover:bg-green-200 transition">
                        ✅ Approuver
                      </button>
                      <button onClick={() => handleReject(s.id)}
                        className="px-3 py-1.5 bg-red-100 text-red-600 rounded-lg text-sm font-semibold hover:bg-red-200 transition">
                        ❌ Rejeter
                      </button>
                    </div>
                  </div>

                  {/* Description */}
                  <p className="text-sm text-slate-500 mt-2 line-clamp-2">{s.description}</p>
                  {s.extractionNotes && (
                    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                      <p className="text-xs font-semibold text-amber-800">Points à vérifier</p>
                      <p className="text-sm text-amber-900 mt-1">{s.extractionNotes}</p>
                    </div>
                  )}

                  {s.source && (!s.extractionEvidence || !Object.values(s.extractionEvidence).some((item: any) => item?.verified && item?.quote)) && (
                    <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                      Aucune citation textuelle vérifiée n’est disponible pour cette annonce. Contrôle la page officielle et les informations essentielles avant toute approbation.
                    </div>
                  )}
                  {s.extractionEvidence && Object.values(s.extractionEvidence).some((item: any) => item?.verified && item?.quote) && (
                    <details className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3">
                      <summary className="cursor-pointer text-sm font-semibold text-blue-900">
                        Voir les preuves textuelles des informations extraites
                      </summary>
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        {Object.entries(s.extractionEvidence)
                          .filter(([, item]: [string, any]) => item?.verified && item?.quote)
                          .map(([field, item]: [string, any]) => (
                            <div key={field} className="rounded-lg border border-blue-100 bg-white p-3">
                              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{({
                                title: 'Titre', provider: 'Organisme', description: 'Description',
                                countries: 'Éligibilité géographique', level: 'Niveau d’études',
                                type: 'Type de financement', amount: 'Montant', currency: 'Devise',
                                deadline: 'Date limite', benefits: 'Avantages', requirements: 'Conditions',
                              } as Record<string, string>)[field] || field}</p>
                              <blockquote className="mt-1 border-l-2 border-blue-300 pl-3 text-sm text-slate-800">
                                {item.quote}
                              </blockquote>
                              {safeExternalUrl(item.sourceUrl) && (
                                <a href={safeExternalUrl(item.sourceUrl) || undefined} target="_blank" rel="noopener noreferrer"
                                  className="mt-2 inline-block text-xs text-indigo-600 hover:underline">
                                  Source officielle : {item.sourceTitle || 'ouvrir la page'}
                                </a>
                              )}
                            </div>
                          ))}
                      </div>
                      <p className="mt-2 text-xs text-blue-800">Les citations sont vérifiées automatiquement par correspondance avec le texte récupéré sur la page officielle. Elles restent à contrôler humainement avant approbation.</p>
                    </details>
                  )}

                  {/* Tags */}
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full text-xs">{s.type}</span>
                    {s.level?.slice(0, 2).map((l: string) => (
                      <span key={l} className="px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-full text-xs">{l}</span>
                    ))}
                    {s.countries?.slice(0, 3).map((c: string) => (
                      <span key={c} className="px-2 py-0.5 bg-green-50 text-green-600 rounded-full text-xs">{c}</span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
          {pendingPages > 1 && (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
              <button
                type="button"
                onClick={() => { setSelected([]); setPendingPage(page => Math.max(1, page - 1)) }}
                disabled={pendingPage <= 1 || loading}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Précédent
              </button>
              <p className="text-sm text-slate-600">Page {pendingPage} sur {pendingPages} · {pendingCount} annonce(s) en attente</p>
              <button
                type="button"
                onClick={() => { setSelected([]); setPendingPage(page => Math.min(pendingPages, page + 1)) }}
                disabled={pendingPage >= pendingPages || loading}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Suivant
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}