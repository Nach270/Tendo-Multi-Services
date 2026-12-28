import { useState, useEffect } from 'react';
import { Check, MessageCircle, Search, XCircle } from 'lucide-react';
import type { CommandeSuiviDTO } from '../shared/types.ts';
import {
  formaterDateHeure,
  formaterPrix,
  LIBELLES_METHODE,
  LIBELLES_PAIEMENT,
  LIBELLES_STATUT,
  lienWhatsApp,
  STATUTS_LIVRAISON,
  STATUTS_RETRAIT,
} from '../shared/format.ts';

interface TrackingViewProps {
  initialReference?: string;
  initialCode?: string;
}

export function TrackingView({ initialReference = '', initialCode = '' }: TrackingViewProps) {
  const [reference, setReference] = useState(initialReference);
  const [codeVerification, setCodeVerification] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [commande, setCommande] = useState<CommandeSuiviDTO | null>(null);
  const [cancelConfirm, setCancelConfirm] = useState(false);

  const rechercher = async (refVal: string, codeVal: string) => {
    setError(null);
    setLoading(true);
    setCancelConfirm(false);
    try {
      const response = await fetch('/api/suivi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference: refVal.trim().toUpperCase(),
          codeVerification: codeVal.trim().toUpperCase(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setCommande(null);
        setError(data?.error || 'Commande introuvable.');
        return;
      }
      setCommande(data.commande);
    } catch {
      setError('Impossible de joindre le serveur. Vérifiez votre connexion.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialReference && initialCode) {
      setReference(initialReference);
      setCodeVerification(initialCode);
      rechercher(initialReference, initialCode);
    }
  }, [initialReference, initialCode]);

  const handleCancel = async () => {
    if (!commande) return;
    setCancelling(true);
    setError(null);
    try {
      const res = await fetch('/api/suivi/annuler', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference: commande.reference,
          codeVerification: codeVerification.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Annulation impossible.');
        return;
      }
      setCancelConfirm(false);
      await rechercher(commande.reference, codeVerification);
    } catch {
      setError('Erreur réseau lors de l’annulation.');
    } finally {
      setCancelling(false);
    }
  };

  const steps =
    commande?.modeReception === 'retrait' ? STATUTS_RETRAIT : STATUTS_LIVRAISON;
  const currentIdx = commande ? steps.indexOf(commande.statutCommande as never) : -1;
  const canCancel =
    commande !== null &&
    !['expediee', 'livree', 'remise', 'annulee'].includes(commande.statutCommande);

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <div className="max-w-xl mb-10">
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-ink)]">
          Suivi de commande
        </h1>
        <p className="text-sm text-[var(--color-ink-muted)] mt-2 leading-relaxed">
          Renseignez votre référence unique (ex. <span className="font-mono">TM-2026-XXXXXX</span>)
          et votre code de vérification à 6 caractères pour consulter le statut de préparation et de
          paiement.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          rechercher(reference, codeVerification);
        }}
        className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-5 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] mb-8"
      >
        <div className="sm:col-span-5">
          <label htmlFor="suivi-ref" className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
            Référence de commande
          </label>
          <input
            id="suivi-ref"
            required
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="TM-2026-XXXXXX"
            className="w-full h-11 px-3.5 rounded-md border border-[var(--color-line)] bg-[var(--color-canvas)] font-mono text-sm uppercase"
          />
        </div>
        <div className="sm:col-span-4">
          <label htmlFor="suivi-code" className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
            Code de vérification
          </label>
          <input
            id="suivi-code"
            required
            value={codeVerification}
            onChange={(e) => setCodeVerification(e.target.value)}
            placeholder="ABC123"
            className="w-full h-11 px-3.5 rounded-md border border-[var(--color-line)] bg-[var(--color-canvas)] font-mono text-sm uppercase"
          />
        </div>
        <div className="sm:col-span-3 flex items-end">
          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 px-4 rounded-md bg-[var(--color-accent)] text-white text-sm font-semibold hover:bg-[var(--color-accent-hover)] disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            {loading ? 'Recherche…' : 'Consulter'}
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-md border border-red-200 bg-red-50 text-red-800 text-sm mb-8"
        >
          {error}
        </div>
      )}

      {commande && (
        <div className="space-y-8 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-[var(--color-line)]">
            <div>
              <p className="text-xs text-[var(--color-ink-muted)]">
                Commande {commande.modeReception === 'retrait' ? 'en retrait boutique' : 'en livraison'} ·{' '}
                {formaterDateHeure(commande.createdAt)}
              </p>
              <h2 className="text-2xl font-semibold font-mono tabular-nums text-[var(--color-ink)] mt-1">
                {commande.reference}
              </h2>
              <p className="text-sm text-[var(--color-ink-muted)] mt-1">
                {commande.clientNom} · {commande.zoneNom}
              </p>
            </div>
            <div className="sm:text-right space-y-1">
              <p className="text-sm font-semibold text-[var(--color-ink)]">
                Statut :{' '}
                <span
                  className={
                    commande.statutCommande === 'annulee'
                      ? 'text-red-700'
                      : 'text-[var(--color-accent)]'
                  }
                >
                  {LIBELLES_STATUT[commande.statutCommande] || commande.statutCommande}
                </span>
              </p>
              <p className="text-xs text-[var(--color-ink-muted)]">
                Paiement :{' '}
                <strong
                  className={
                    commande.statutPaiement === 'verifie'
                      ? 'text-emerald-700'
                      : commande.statutPaiement === 'rembourse'
                        ? 'text-amber-700'
                        : 'text-[var(--color-ink)]'
                  }
                >
                  {LIBELLES_PAIEMENT[commande.statutPaiement] || commande.statutPaiement}
                </strong>
              </p>
            </div>
          </div>

          {/* Progression timeline */}
          {commande.statutCommande === 'annulee' ? (
            <div className="flex items-start gap-3 p-4 rounded-md bg-red-50 border border-red-200 text-red-900 text-sm">
              <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Commande annulée</p>
                <p className="text-xs mt-0.5">
                  Les articles réservés ont été remis en stock disponible.
                </p>
              </div>
            </div>
          ) : (
            <ol className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {steps.map((st, idx) => {
                const done = idx <= currentIdx;
                return (
                  <li key={st} className="space-y-2">
                    <div
                      className={`h-1.5 rounded-full ${
                        done ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-line)]'
                      }`}
                    />
                    <div className="flex items-center gap-1.5">
                      {done && <Check className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0" />}
                      <span
                        className={`text-xs font-medium ${
                          done ? 'text-[var(--color-ink)]' : 'text-[var(--color-ink-muted)]'
                        }`}
                      >
                        {LIBELLES_STATUT[st]}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {/* Instructions paiement si en attente */}
          {commande.statutPaiement === 'en_attente' && commande.statutCommande !== 'annulee' && (
            <div className="p-4 rounded-md bg-[var(--color-canvas)] border border-[var(--color-line)] space-y-2">
              <p className="text-sm font-semibold text-[var(--color-ink)]">
                {commande.instructionsPaiement.titre} ·{' '}
                <span className="font-mono">{formaterPrix(commande.totalCentimes)}</span>
              </p>
              <p className="text-xs text-[var(--color-ink-muted)]">
                Réservation active jusqu’au {formaterDateHeure(commande.expireReservationAt)}.
              </p>
              <ul className="text-xs text-[var(--color-ink-muted)] list-disc pl-5 space-y-1">
                {commande.instructionsPaiement.details.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Lignes figées */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-muted)]">
                  <th className="py-2.5 text-left font-medium">Article</th>
                  <th className="py-2.5 text-right font-medium">Qté</th>
                  <th className="py-2.5 text-right font-medium">P.U.</th>
                  <th className="py-2.5 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                {commande.lignes.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-[var(--color-ink)]">{l.produitNom}</p>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        {l.varianteNom} · <span className="font-mono">{l.sku}</span>
                        {l.palierAppliqueMin ? ` · palier ${l.palierAppliqueMin}+` : ''}
                      </p>
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums">{l.quantite}</td>
                    <td className="py-3 text-right font-mono tabular-nums">
                      {formaterPrix(l.prixUnitaireCentimes)}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums font-medium">
                      {formaterPrix(l.totalLigneCentimes)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-[var(--color-line)] text-sm">
                <tr>
                  <td colSpan={3} className="pt-3 text-right text-[var(--color-ink-muted)]">
                    Sous-total
                  </td>
                  <td className="pt-3 text-right font-mono tabular-nums">
                    {formaterPrix(commande.sousTotalCentimes)}
                  </td>
                </tr>
                <tr>
                  <td colSpan={3} className="py-1 text-right text-[var(--color-ink-muted)]">
                    {commande.modeReception === 'retrait' ? 'Retrait boutique' : 'Livraison'}
                  </td>
                  <td className="py-1 text-right font-mono tabular-nums">
                    {commande.fraisLivraisonCentimes === 0
                      ? 'Gratuit'
                      : formaterPrix(commande.fraisLivraisonCentimes)}
                  </td>
                </tr>
                <tr className="font-semibold text-[var(--color-ink)]">
                  <td colSpan={3} className="pt-2 text-right">
                    Total ({LIBELLES_METHODE[commande.methodePaiement] || commande.methodePaiement})
                  </td>
                  <td className="pt-2 text-right font-mono tabular-nums">
                    {formaterPrix(commande.totalCentimes)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Historique des statuts */}
          <div className="pt-4 border-t border-[var(--color-line)] space-y-3">
            <h3 className="text-sm font-semibold text-[var(--color-ink)]">Historique</h3>
            <ul className="space-y-2.5 text-xs">
              {commande.historique.map((h) => (
                <li key={h.id} className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-3">
                  <span className="font-mono tabular-nums text-[var(--color-ink-muted)] shrink-0">
                    {formaterDateHeure(h.createdAt)}
                  </span>
                  <span className="font-medium text-[var(--color-ink)]">
                    {LIBELLES_STATUT[h.nouveauStatut] || h.nouveauStatut}
                  </span>
                  <span className="text-[var(--color-ink-muted)]">{h.commentaire}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Actions bas de page */}
          <div className="pt-4 border-t border-[var(--color-line)] flex flex-wrap items-center justify-between gap-4">
            <a
              href={lienWhatsApp(
                `Bonjour Tendo Multiservices, je souhaite des informations sur ma commande ${commande.reference}.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            >
              <MessageCircle className="w-4 h-4" /> Assistance WhatsApp
            </a>

            {canCancel && !cancelConfirm && (
              <button
                type="button"
                onClick={() => setCancelConfirm(true)}
                className="text-sm font-medium text-red-700 hover:text-red-800"
              >
                Annuler cette commande
              </button>
            )}

            {canCancel && cancelConfirm && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--color-ink-muted)]">Confirmer l’annulation ?</span>
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={handleCancel}
                  className="px-3 py-1.5 text-xs font-medium bg-red-700 text-white rounded-md hover:bg-red-800 disabled:opacity-50"
                >
                  {cancelling ? 'Annulation…' : 'Oui, annuler'}
                </button>
                <button
                  type="button"
                  onClick={() => setCancelConfirm(false)}
                  className="px-3 py-1.5 text-xs font-medium border border-[var(--color-line)] rounded-md"
                >
                  Conserver
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
