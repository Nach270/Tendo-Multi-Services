import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Copy, MessageCircle, ShieldCheck } from 'lucide-react';
import type { CartItem, ZoneLivraisonDTO } from '../shared/types.ts';
import {
  calculerPrixUnitaireAvecPalier,
  formaterDateHeure,
  formaterPrix,
  LIBELLES_METHODE,
  lienWhatsApp,
} from '../shared/format.ts';

interface CheckoutResult {
  reference: string;
  codeVerification: string;
  modeReception: string;
  statutCommande: string;
  statutPaiement: string;
  methodePaiement: string;
  sousTotalCentimes: number;
  fraisLivraisonCentimes: number;
  totalCentimes: number;
  devise: string;
  zoneNom: string;
  expireReservationAt: string;
  instructionsPaiement: {
    titre: string;
    details: string[];
    referenceACommuniquer: string;
  };
}

interface CheckoutViewProps {
  items: CartItem[];
  zones: ZoneLivraisonDTO[];
  idempotencyKey: string;
  onBack: () => void;
  onOrderSuccess: (reference: string, codeVerification: string) => void;
  onGoToTracking: (reference: string, codeVerification: string) => void;
}

export function CheckoutView({
  items,
  zones,
  idempotencyKey,
  onBack,
  onOrderSuccess,
  onGoToTracking,
}: CheckoutViewProps) {
  const pickupZones = zones.filter((z) => z.estRetrait && z.actif);
  const deliveryZones = zones.filter((z) => !z.estRetrait && z.actif);

  const [modeReception, setModeReception] = useState<'livraison' | 'retrait'>(
    deliveryZones.length > 0 ? 'livraison' : 'retrait',
  );
  const [zoneId, setZoneId] = useState<number>(
    deliveryZones[0]?.id ?? pickupZones[0]?.id ?? 0,
  );
  const [methodePaiement, setMethodePaiement] = useState<
    'virement' | 'mobile_money' | 'especes_retrait'
  >('virement');

  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [telephone, setTelephone] = useState('');
  const [ligne1, setLigne1] = useState('');
  const [ligne2, setLigne2] = useState('');
  const [ville, setVille] = useState('');
  const [codePostal, setCodePostal] = useState('');
  const [notesClient, setNotesClient] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<CheckoutResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<'ref' | 'code' | null>(null);

  useEffect(() => {
    if (modeReception === 'retrait') {
      if (pickupZones.length > 0) setZoneId(pickupZones[0].id);
    } else {
      if (deliveryZones.length > 0 && !deliveryZones.some((z) => z.id === zoneId)) {
        setZoneId(deliveryZones[0].id);
      }
      if (methodePaiement === 'especes_retrait') {
        setMethodePaiement('virement');
      }
    }
  }, [modeReception, pickupZones, deliveryZones, zoneId, methodePaiement]);

  const computedLines = items.map((item) => {
    const { prixUnitaireCentimes, palierAppliqueMin } = calculerPrixUnitaireAvecPalier(
      item.prixUnitaireCentimes,
      item.paliers,
      item.quantite,
    );
    return {
      ...item,
      prixApplique: prixUnitaireCentimes,
      palierAppliqueMin,
      totalLigne: prixUnitaireCentimes * item.quantite,
    };
  });

  const sousTotalCentimes = computedLines.reduce((acc, l) => acc + l.totalLigne, 0);
  const selectedZone = zones.find((z) => z.id === zoneId) || null;
  let fraisLivraisonCentimes = 0;
  if (modeReception === 'livraison' && selectedZone) {
    if (
      selectedZone.gratuitDesCentimes !== null &&
      sousTotalCentimes >= selectedZone.gratuitDesCentimes
    ) {
      fraisLivraisonCentimes = 0;
    } else {
      fraisLivraisonCentimes = selectedZone.fraisCentimes;
    }
  }
  const totalCentimes = sousTotalCentimes + fraisLivraisonCentimes;

  const copyText = (text: string, key: 'ref' | 'code') => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch('/api/commandes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          client: { nom, email, telephone },
          modeReception,
          zoneId,
          methodePaiement,
          adresse:
            modeReception === 'livraison'
              ? { ligne1, ligne2, ville, codePostal, pays: 'France' }
              : undefined,
          notesClient,
          items: items.map((i) => ({ varianteId: i.varianteId, quantite: i.quantite })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || 'Impossible de valider la commande.');
        return;
      }
      setConfirmation(data.commande);
      onOrderSuccess(data.commande.reference, data.commande.codeVerification);
    } catch {
      setError(
        'Connexion interrompue. Vous pouvez cliquer à nouveau sur « Confirmer la commande » : aucun doublon ne sera créé.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmation) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
        <div className="border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] p-6 sm:p-10 space-y-8">
          <div className="flex items-start gap-4">
            <CheckCircle2 className="w-8 h-8 text-emerald-700 shrink-0 mt-0.5" strokeWidth={1.75} />
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--color-ink)]">
                Commande enregistrée
              </h1>
              <p className="text-sm text-[var(--color-ink-muted)] mt-1.5 leading-relaxed">
                Votre stock est réservé jusqu’au{' '}
                <strong className="text-[var(--color-ink)]">
                  {formaterDateHeure(confirmation.expireReservationAt)}
                </strong>
                . Conservez précieusement votre référence et votre code de vérification pour suivre
                l’avancement.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-6 border-y border-[var(--color-line)]">
            <div>
              <p className="text-xs text-[var(--color-ink-muted)]">Référence unique</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-xl font-semibold font-mono tabular-nums text-[var(--color-ink)]">
                  {confirmation.reference}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(confirmation.reference, 'ref')}
                  className="p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                  aria-label="Copier la référence"
                >
                  <Copy className="w-4 h-4" />
                </button>
                {copiedKey === 'ref' && (
                  <span className="text-xs text-emerald-700 font-medium">Copié</span>
                )}
              </div>
            </div>

            <div>
              <p className="text-xs text-[var(--color-ink-muted)]">Code de vérification</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-xl font-semibold font-mono tabular-nums text-[var(--color-accent)]">
                  {confirmation.codeVerification}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(confirmation.codeVerification, 'code')}
                  className="p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                  aria-label="Copier le code de vérification"
                >
                  <Copy className="w-4 h-4" />
                </button>
                {copiedKey === 'code' && (
                  <span className="text-xs text-emerald-700 font-medium">Copié</span>
                )}
              </div>
            </div>
          </div>

          {/* Payment instructions */}
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-[var(--color-ink)]">
              {confirmation.instructionsPaiement.titre}
            </h2>
            <p className="text-sm font-mono tabular-nums text-[var(--color-ink)]">
              Montant total à régler : <strong>{formaterPrix(confirmation.totalCentimes)}</strong>
              {' · '}
              {LIBELLES_METHODE[confirmation.methodePaiement] || confirmation.methodePaiement}
            </p>
            <ul className="space-y-2 text-sm text-[var(--color-ink-muted)] list-disc pl-5">
              {confirmation.instructionsPaiement.details.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={() => onGoToTracking(confirmation.reference, confirmation.codeVerification)}
              className="flex-1 py-3 px-5 rounded-md bg-[var(--color-accent)] text-white text-sm font-semibold hover:bg-[var(--color-accent-hover)] transition-colors"
            >
              Suivre ma commande
            </button>
            <a
              href={lienWhatsApp(
                `Bonjour Tendo Multiservices, je viens de passer la commande ${confirmation.reference} (${formaterPrix(confirmation.totalCentimes)}).`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="py-3 px-5 rounded-md border border-[var(--color-line)] text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)] inline-flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" /> Contacter sur WhatsApp
            </a>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] mb-8"
      >
        <ArrowLeft className="w-4 h-4" /> Retour au catalogue
      </button>

      <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-ink)] mb-2">
        Finaliser la commande
      </h1>
      <p className="text-sm text-[var(--color-ink-muted)] mb-10">
        Commande sans création de compte · aucun paiement par carte stocké · réservation garantie 24 h.
      </p>

      {items.length === 0 ? (
        <div className="p-8 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] text-center">
          <p className="text-base text-[var(--color-ink)]">Votre panier est vide.</p>
          <button
            type="button"
            onClick={onBack}
            className="mt-4 px-5 py-2.5 text-sm font-medium bg-[var(--color-ink)] text-white rounded-md"
          >
            Voir le catalogue
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7 space-y-8">
            {error && (
              <div
                role="alert"
                className="p-4 rounded-md border border-red-200 bg-red-50 text-red-800 text-sm"
              >
                {error}
              </div>
            )}

            {/* Coordonnées */}
            <fieldset className="space-y-4">
              <legend className="text-lg font-semibold text-[var(--color-ink)] pb-2 border-b border-[var(--color-line)] w-full">
                1. Coordonnées
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="sm:col-span-2">
                  <label htmlFor="cmd-nom" className="block text-xs font-medium text-[var(--color-ink)] mb-1.5">
                    Nom complet ou raison sociale *
                  </label>
                  <input
                    id="cmd-nom"
                    required
                    value={nom}
                    onChange={(e) => setNom(e.target.value)}
                    placeholder="Ex. Atelier Claire Dupont"
                    className="w-full h-11 px-3.5 rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cmd-email" className="block text-xs font-medium text-[var(--color-ink)] mb-1.5">
                    Adresse e-mail *
                  </label>
                  <input
                    id="cmd-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contact@exemple.fr"
                    className="w-full h-11 px-3.5 rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cmd-tel" className="block text-xs font-medium text-[var(--color-ink)] mb-1.5">
                    Téléphone / WhatsApp *
                  </label>
                  <input
                    id="cmd-tel"
                    type="tel"
                    required
                    value={telephone}
                    onChange={(e) => setTelephone(e.target.value)}
                    placeholder="+33 6 12 34 56 78"
                    className="w-full h-11 px-3.5 rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] text-sm"
                  />
                </div>
              </div>
            </fieldset>

            {/* Mode de réception */}
            <fieldset className="space-y-4">
              <legend className="text-lg font-semibold text-[var(--color-ink)] pb-2 border-b border-[var(--color-line)] w-full">
                2. Livraison ou retrait
              </legend>
              <div className="flex gap-2 p-1 bg-[var(--color-surface-muted)] rounded-md w-fit">
                <button
                  type="button"
                  onClick={() => setModeReception('livraison')}
                  disabled={deliveryZones.length === 0}
                  className={`px-4 py-2 text-sm font-medium rounded-sm transition-colors ${
                    modeReception === 'livraison'
                      ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                      : 'text-[var(--color-ink-muted)]'
                  }`}
                >
                  Livraison
                </button>
                <button
                  type="button"
                  onClick={() => setModeReception('retrait')}
                  disabled={pickupZones.length === 0}
                  className={`px-4 py-2 text-sm font-medium rounded-sm transition-colors ${
                    modeReception === 'retrait'
                      ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                      : 'text-[var(--color-ink-muted)]'
                  }`}
                >
                  Retrait en boutique (gratuit)
                </button>
              </div>

              <div className="space-y-2.5">
                {(modeReception === 'livraison' ? deliveryZones : pickupZones).map((z) => {
                  const active = z.id === zoneId;
                  const offert =
                    z.gratuitDesCentimes !== null && sousTotalCentimes >= z.gratuitDesCentimes;
                  return (
                    <label
                      key={z.id}
                      className={`flex items-center justify-between gap-4 p-4 rounded-md border cursor-pointer transition-colors ${
                        active
                          ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)]'
                          : 'border-[var(--color-line)] bg-[var(--color-surface)] hover:border-[var(--color-ink-muted)]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="zone"
                          checked={active}
                          onChange={() => setZoneId(z.id)}
                          className="mt-1 accent-[var(--color-accent)]"
                        />
                        <div>
                          <p className="text-sm font-medium text-[var(--color-ink)]">{z.nom}</p>
                          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                            Délai indicatif : {z.delaiEstime}
                            {z.gratuitDesCentimes !== null
                              ? ` · offert dès ${formaterPrix(z.gratuitDesCentimes)}`
                              : ''}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-mono tabular-nums font-medium text-[var(--color-ink)] shrink-0">
                        {z.estRetrait || offert || z.fraisCentimes === 0
                          ? 'Gratuit'
                          : formaterPrix(z.fraisCentimes)}
                      </span>
                    </label>
                  );
                })}
              </div>

              {modeReception === 'livraison' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="cmd-adr" className="block text-xs font-medium text-[var(--color-ink)] mb-1.5">
                      Adresse de livraison *
                    </label>
                    <input
                      id="cmd-adr"
                      required
                      value={ligne1}
                      onChange={(e) => setLigne1(e.target.value)}
                      placeholder="Numéro, rue, avenue"
                      className="w-full h-11 px-3.5 rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="cmd-adr2" className="block text-xs font-medium text-[var(--color-ink)] mb-1.5">
                      Complément d’adresse
                    </label>
                    <input
                      id="cmd-adr2"
                      value={ligne2}
                      onChange={(e) => setLigne2(e.target.value)}
                      placeholder="Bâtiment, étage, point de repère"
                      className="w-full h-11 px-3.5 rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="cmd-ville" className="block text-xs font-medium text-[var(--color-ink)] mb-1.5">
                      Ville *
                    </label>
                    <input
                      id="cmd-ville"
                      required
                      value={ville}
                      onChange={(e) => setVille(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="cmd-cp" className="block text-xs font-medium text-[var(--color-ink)] mb-1.5">
                      Code postal
                    </label>
                    <input
                      id="cmd-cp"
                      value={codePostal}
                      onChange={(e) => setCodePostal(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] text-sm font-mono"
                    />
                  </div>
                </div>
              )}
            </fieldset>

            {/* Paiement vérifié manuellement */}
            <fieldset className="space-y-4">
              <legend className="text-lg font-semibold text-[var(--color-ink)] pb-2 border-b border-[var(--color-line)] w-full">
                3. Mode de paiement (vérifié manuellement)
              </legend>
              <div className="space-y-2.5">
                {[
                  {
                    id: 'virement' as const,
                    label: 'Virement bancaire',
                    desc: 'Instructions et référence affichées immédiatement après validation.',
                    disabled: false,
                  },
                  {
                    id: 'mobile_money' as const,
                    label: 'Mobile Money',
                    desc: 'Paiement vérifié manuellement par l’équipe avant expédition.',
                    disabled: false,
                  },
                  {
                    id: 'especes_retrait' as const,
                    label: 'Espèces au retrait en boutique',
                    desc: 'Disponible uniquement en mode retrait à l’atelier.',
                    disabled: modeReception !== 'retrait',
                  },
                ]
                  .filter((m) => !m.disabled)
                  .map((m) => (
                    <label
                      key={m.id}
                      className={`flex items-start gap-3 p-4 rounded-md border cursor-pointer transition-colors ${
                        methodePaiement === m.id
                          ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)]'
                          : 'border-[var(--color-line)] bg-[var(--color-surface)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="methode"
                        checked={methodePaiement === m.id}
                        onChange={() => setMethodePaiement(m.id)}
                        className="mt-1 accent-[var(--color-accent)]"
                      />
                      <div>
                        <p className="text-sm font-medium text-[var(--color-ink)]">{m.label}</p>
                        <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">{m.desc}</p>
                      </div>
                    </label>
                  ))}
              </div>

              <div>
                <label htmlFor="cmd-notes" className="block text-xs font-medium text-[var(--color-ink)] mb-1.5">
                  Instructions particulières (optionnel)
                </label>
                <textarea
                  id="cmd-notes"
                  rows={2}
                  value={notesClient}
                  onChange={(e) => setNotesClient(e.target.value)}
                  placeholder="Créneau de retrait, consigne livreur, demande de facture pro…"
                  className="w-full p-3 rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] text-sm"
                />
              </div>
            </fieldset>
          </div>

          {/* Récapitulatif fixe droite */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] p-6 space-y-5">
            <h2 className="text-base font-semibold text-[var(--color-ink)]">
              Récapitulatif de commande
            </h2>

            <ul className="divide-y divide-[var(--color-line)] text-sm">
              {computedLines.map((l) => (
                <li key={l.varianteId} className="py-3 flex justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--color-ink)] truncate">{l.produitNom}</p>
                    <p className="text-xs text-[var(--color-ink-muted)]">
                      {l.varianteNom} · {l.quantite} ×{' '}
                      <span className="font-mono tabular-nums">{formaterPrix(l.prixApplique)}</span>
                      {l.palierAppliqueMin ? ` (palier ${l.palierAppliqueMin}+)` : ''}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums font-medium text-[var(--color-ink)] shrink-0">
                    {formaterPrix(l.totalLigne)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="space-y-2 pt-3 border-t border-[var(--color-line)] text-sm">
              <div className="flex justify-between text-[var(--color-ink-muted)]">
                <span>Sous-total articles</span>
                <span className="font-mono tabular-nums">{formaterPrix(sousTotalCentimes)}</span>
              </div>
              <div className="flex justify-between text-[var(--color-ink-muted)]">
                <span>{modeReception === 'retrait' ? 'Retrait en boutique' : 'Livraison'}</span>
                <span className="font-mono tabular-nums">
                  {fraisLivraisonCentimes === 0 ? 'Gratuit' : formaterPrix(fraisLivraisonCentimes)}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[var(--color-ink)] pt-2 border-t border-[var(--color-line)]">
                <span>Total estimé</span>
                <span className="font-mono tabular-nums">{formaterPrix(totalCentimes)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !zoneId}
              className="w-full py-3.5 px-5 rounded-md bg-[var(--color-accent)] text-white text-sm font-semibold hover:bg-[var(--color-accent-hover)] disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Validation en cours…' : 'Confirmer et réserver le stock'}
            </button>

            <p className="text-xs text-[var(--color-ink-muted)] flex items-start gap-2 leading-relaxed">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[var(--color-ink-muted)]" />
              Le serveur vérifie la disponibilité et recalcule chaque palier de prix et les frais de
              livraison lors de la validation atomique. Protection anti-doublon incluse.
            </p>
          </aside>
        </form>
      )}
    </section>
  );
}
