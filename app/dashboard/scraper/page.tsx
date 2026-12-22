'use client'

import { useCallback, useEffect, useState } from 'react'
import { scraperApi } from '@/lib/api'

type ScraperStats = {
  approved: number
  rejected: number
  total: number
  scrapedApproved?: number
  scrapedRejected?: number
  scrapedPending?: number
  approvedManual?: number
  avgConfidence: number | null
  automation?: {
    run?: {
      state: 'IDLE' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'
      startedAt?: string | null
      finishedAt?: string | null
      durationMs?: number | null
      lastResult?: {
        candidatesFound?: number
        processed?: number
        autoPublished?: number
        queuedForReview?: number
        ignoredUnreliable?: number
        errors?: number
      } | null
      lastError?: string | null
    }
    aiExtractionReady: boolean
    webDiscoveryReady: boolean
    discoveryProvider: string
    activeSources: string[]
    sourcePolicy?: string
    maxCandidatesPerRun: number
    schedule: string
    candidates?: { total: number; pending: number; errors: number; unverified: number }
    failedDeliveries?: number
    recentRuns?: Array<{ id: string; status: string; startedAt: string; finishedAt?: string | null; durationMs?: number | null; error?: string | null }>
  }
}

export default function ScraperPage() {
  const [stats, setStats] = useState<ScraperStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    try {
      const statsResponse = await scraperApi.getStats()
      setStats(statsResponse.data?.stats || null)
    } catch (error) {
      console.error('Erreur de chargement du scraper', error)
      setMessage('Impossible de récupérer les informations du scraper. Vérifie la connexion au serveur.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    const interval = window.setInterval(load, 30000)
    return () => window.clearInterval(interval)
  }, [load])

  const run = async () => {
    setRunning(true)
    setMessage('')
    try {
      const response = await scraperApi.run()
      setMessage(response.data?.message || 'La collecte a été demandée. Les résultats apparaîtront ici après traitement.')
      window.setTimeout(load, 5000)
    } catch (error: any) {
      setMessage(error.response?.data?.error || 'Le lancement du scraper a échoué.')
    } finally {
      setRunning(false)
    }
  }

  if (loading) {
    return <div className="flex h-64 items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-b-2 border-indigo-600" /></div>
  }

  const automation = stats?.automation
  const readiness = [
    { label: 'Extraction par IA', ready: Boolean(automation?.aiExtractionReady), detail: 'Groq ou Gemini' },
    { label: 'Découverte Web', ready: Boolean(automation?.webDiscoveryReady), detail: automation?.discoveryProvider || 'Aucun moteur configuré' },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">Automatisation des bourses</h1>
          <p className="mt-2 text-slate-500">Suivi de la collecte, de l’analyse IA et de la publication automatique des offres fiables.</p>
        </div>
        <button onClick={run} disabled={running} className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60">
          {running ? 'Lancement…' : '↻ Lancer une collecte'}
        </button>
      </div>

      {message && <div role="status" className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-800">{message}</div>}

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Collectées par le scraper', value: stats?.total ?? 0 },
          { label: 'Publiées par le scraper', value: stats?.scrapedApproved ?? 0 },
          { label: 'À vérifier', value: stats?.scrapedPending ?? 0 },
          { label: 'Écartées par le scraper', value: stats?.scrapedRejected ?? 0 },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-3xl font-bold text-slate-900">{item.value}</p>
            <p className="mt-1 text-sm text-slate-500">{item.label}</p>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Candidats mémorisés', value: automation?.candidates?.total ?? 0 },
          { label: 'Sources à vérifier', value: automation?.candidates?.unverified ?? 0 },
          { label: 'Candidats en erreur', value: automation?.candidates?.errors ?? 0 },
          { label: 'Livraisons à relancer', value: automation?.failedDeliveries ?? 0 },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-2xl font-bold text-slate-900">{item.value}</p>
            <p className="mt-1 text-sm text-slate-500">{item.label}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">Dernière exécution</h2>
            <p className="mt-1 text-sm text-slate-500">État réel du dernier traitement connu par le serveur.</p>
          </div>
          <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${
            automation?.run?.state === 'RUNNING' ? 'bg-blue-100 text-blue-700' :
            automation?.run?.state === 'SUCCEEDED' ? 'bg-green-100 text-green-700' :
            automation?.run?.state === 'FAILED' ? 'bg-red-100 text-red-700' :
            'bg-slate-100 text-slate-600'
          }`}>
            {automation?.run?.state === 'RUNNING' ? 'En cours' :
              automation?.run?.state === 'SUCCEEDED' ? 'Terminée' :
              automation?.run?.state === 'FAILED' ? 'Échec' : 'Aucune exécution connue'}
          </span>
        </div>
        {automation?.run?.startedAt && <p className="mt-3 text-sm text-slate-600">Démarrée : {new Date(automation.run.startedAt).toLocaleString('fr-FR')}</p>}
        {automation?.run?.finishedAt && <p className="mt-1 text-sm text-slate-600">Terminée : {new Date(automation.run.finishedAt).toLocaleString('fr-FR')} · Durée : {Math.round((automation.run.durationMs || 0) / 1000)} s</p>}
        {automation?.run?.lastResult && (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ['Liens trouvés', automation.run.lastResult.candidatesFound ?? 0],
              ['Pages analysées', automation.run.lastResult.processed ?? 0],
              ['Publiées', automation.run.lastResult.autoPublished ?? 0],
              ['À vérifier', automation.run.lastResult.queuedForReview ?? 0],
              ['Ignorées', automation.run.lastResult.ignoredUnreliable ?? 0],
              ['Erreurs', automation.run.lastResult.errors ?? 0],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-lg bg-slate-50 p-3">
                <p className="text-xl font-bold text-slate-900">{value}</p>
                <p className="text-xs text-slate-500">{label}</p>
              </div>
            ))}
          </div>
        )}
        {automation?.run?.lastError && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{automation.run.lastError}</p>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
        <h2 className="font-semibold text-slate-900">Historique des exécutions</h2>
        <p className="mt-1 text-sm text-slate-500">Les dix derniers traitements enregistrés dans PostgreSQL.</p>
        {automation?.recentRuns?.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">État</th><th className="px-3 py-2">Durée</th><th className="px-3 py-2">Erreur</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {automation.recentRuns.map((item) => (
                  <tr key={item.id}>
                    <td className="whitespace-nowrap px-3 py-3">{new Date(item.startedAt).toLocaleString('fr-FR')}</td>
                    <td className="px-3 py-3">
                      <span className={`rounded-full px-2 py-1 text-xs font-semibold ${item.status === 'SUCCEEDED' ? 'bg-green-100 text-green-700' : item.status === 'FAILED' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>
                        {item.status === 'SUCCEEDED' ? 'Terminée' : item.status === 'FAILED' ? 'Échec' : 'En cours'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">{item.durationMs == null ? '—' : `${Math.round(item.durationMs / 1000)} s`}</td>
                    <td className="max-w-xs px-3 py-3 text-red-700">{item.error || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="mt-4 text-sm text-slate-500">Aucun historique disponible pour le moment.</p>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
        <h2 className="font-semibold text-slate-900">État de l’automatisation</h2>
        <p className="mt-1 text-sm text-slate-500">Le système actualise ces informations automatiquement toutes les 30 secondes.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {readiness.map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
              <div>
                <p className="font-medium text-slate-800">{item.label}</p>
                <p className="text-sm text-slate-500">{item.detail}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${item.ready ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                {item.ready ? 'Configuré' : 'À configurer'}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-2 text-sm text-slate-600 sm:grid-cols-3">
          <p><strong>Planification :</strong> {automation?.schedule || 'Tous les jours à 03:00 (Africa/Abidjan)'}</p>
          <p><strong>Sources intégrées :</strong> {automation?.activeSources?.length ?? 0}</p>
          <p><strong>Limite par collecte :</strong> {automation?.maxCandidatesPerRun ?? 150} pages</p>
        </div>
        {automation?.activeSources?.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {automation.activeSources.map((source) => <span key={source} className="rounded-lg bg-slate-100 px-3 py-1 text-xs text-slate-600">{source}</span>)}
          </div>
        ) : null}
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Politique de fiabilité des sources</p>
          <p className="mt-1">{automation?.sourcePolicy || 'Les portails spécialisés servent à découvrir les annonces. Une publication automatique doit être confirmée par une page hébergée sur le site officiel de l’organisme financeur.'}</p>
          <p className="mt-2">Les compteurs ci-dessus concernent uniquement les fiches créées par le scraper. Les bourses ajoutées manuellement et approuvées sont comptabilisées séparément dans le reste de l’administration.</p>
          {typeof stats?.approvedManual === 'number' && <p className="mt-1 font-medium">Bourses approuvées hors automatisation : {stats.approvedManual}</p>}
        </div>
        {(!automation?.aiExtractionReady || !automation?.webDiscoveryReady) && (
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Certaines étapes sont désactivées. L’extraction IA nécessite GROQ_API_KEY ou GEMINI_API_KEY. La découverte Web nécessite BRAVE_SEARCH_API_KEY (ou les identifiants Google CSE temporaires).
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5 md:p-6">
        <h2 className="font-semibold text-emerald-900">Publication automatique et revue humaine</h2>
        <p className="mt-1 text-sm text-emerald-800">
          Les annonces issues de domaines officiels déjà vérifiés peuvent être publiées automatiquement si leur confiance atteint 85 % et si les informations essentielles sont complètes. Les nouvelles sources institutionnelles et les fiches crédibles mais incomplètes sont conservées dans « À vérifier » : elles ne sont jamais visibles par les étudiants avant validation par un administrateur.
        </p>
      </section>
    </div>
  )
}
