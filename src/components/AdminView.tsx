import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Boxes,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import type {
  AdminCommandeDTO,
  AppUserDTO,
  CategorieDTO,
  MouvementStockDTO,
  PageInfoDTO,
  ProduitDTO,
  ZoneLivraisonDTO,
} from '../shared/types.ts';
import {
  formaterDateHeure,
  formaterPrix,
  LIBELLES_METHODE,
  LIBELLES_MOUVEMENT,
  LIBELLES_PAIEMENT,
  LIBELLES_ROLE,
  LIBELLES_STATUT,
  STATUTS_LIVRAISON,
  STATUTS_RETRAIT,
} from '../shared/format.ts';

type AdminTab = 'apercu' | 'commandes' | 'catalogue' | 'stocks' | 'zones' | 'pages' | 'equipe';

interface StockRow {
  id: number;
  produitId: number;
  produitNom: string;
  sku: string;
  nom: string;
  taille: string;
  couleur: string;
  stockPhysique: number;
  stockReserve: number;
  stockDisponible: number;
  seuilAlerte: number;
  actif: boolean;
}

interface AdminViewProps {
  categories: CategorieDTO[];
  onPublicDataChanged: () => void;
}

export function AdminView({ categories, onPublicDataChanged }: AdminViewProps) {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [appUser, setAppUser] = useState<AppUserDTO | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('apercu');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [stats, setStats] = useState({
    commandesTotal: 0,
    enAttentePaiement: 0,
    aPreparer: 0,
    caVerifieCentimes: 0,
    alertesStock: 0,
    totalReferences: 0,
  });
  const [commandes, setCommandes] = useState<AdminCommandeDTO[]>([]);
  const [selectedCmdId, setSelectedCmdId] = useState<number | null>(null);
  const [produits, setProduits] = useState<ProduitDTO[]>([]);
  const [stocks, setStocks] = useState<StockRow[]>([]);
  const [mouvements, setMouvements] = useState<MouvementStockDTO[]>([]);
  const [zones, setZones] = useState<ZoneLivraisonDTO[]>([]);
  const [pages, setPages] = useState<PageInfoDTO[]>([]);
  const [membres, setMembres] = useState<AppUserDTO[]>([]);

  // Forms state
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [statusNote, setStatusNote] = useState('');

  const [mvVarId, setMvVarId] = useState<number>(0);
  const [mvType, setMvType] = useState<'entree' | 'sortie' | 'correction'>('entree');
  const [mvQty, setMvQty] = useState<string>('10');
  const [mvMotif, setMvMotif] = useState<string>('');

  const [showNewProd, setShowNewProd] = useState(false);
  const [npNom, setNpNom] = useState('');
  const [npCat, setNpCat] = useState<number>(categories[0]?.id ?? 0);
  const [npDesc, setNpDesc] = useState('');
  const [npMatiere, setNpMatiere] = useState('');
  const [npImage, setNpImage] = useState('/src/assets/images/product_mug_blanc_1798389610980.jpg');
  const [npSku, setNpSku] = useState('');
  const [npVarNom, setNpVarNom] = useState('Standard · Blanc');
  const [npPrix, setNpPrix] = useState('500.00');
  const [npStock, setNpStock] = useState('25');

  const [tierForm, setTierForm] = useState<{ varianteId: number; qte: string; prix: string }>({
    varianteId: 0,
    qte: '10',
    prix: '',
  });

  const [editingPageSlug, setEditingPageSlug] = useState('a-propos');
  const [editPageTitre, setEditPageTitre] = useState('');
  const [editPageContenu, setEditPageContenu] = useState('');

  const [newZoneNom, setNewZoneNom] = useState('');
  const [newZoneCode, setNewZoneCode] = useState('');
  const [newZoneDelai, setNewZoneDelai] = useState('48 h');
  const [newZoneFrais, setNewZoneFrais] = useState('9.90');

  const flash = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  useEffect(() => {
    if (categories.length > 0 && !npCat) setNpCat(categories[0].id);
  }, [categories, npCat]);

  const loadWorkspace = useCallback(async (userProfile: AppUserDTO) => {
    if (userProfile.role === 'lecteur') return;
    try {
      const [statsRes, cmdRes, prodRes, stockRes, zoneRes, pageRes] = await Promise.all([
        authFetch('/api/admin/stats'),
        authFetch('/api/admin/commandes'),
        authFetch('/api/admin/produits'),
        authFetch('/api/admin/stocks'),
        authFetch('/api/admin/zones'),
        fetch('/api/pages'),
      ]);

      if (statsRes.ok) {
        const d = await statsRes.json();
        setStats(d.stats);
      }
      if (cmdRes.ok) {
        const d = await cmdRes.json();
        setCommandes(d.commandes || []);
      }
      if (prodRes.ok) {
        const d = await prodRes.json();
        setProduits(d.produits || []);
      }
      if (stockRes.ok) {
        const d = await stockRes.json();
        setStocks(d.stocks || []);
        setMouvements(d.mouvements || []);
        if (d.stocks?.length > 0) {
          setMvVarId((prev) => prev || d.stocks[0].id);
        }
      }
      if (zoneRes.ok) {
        const d = await zoneRes.json();
        setZones(d.zones || []);
      }
      if (pageRes.ok) {
        const d = await pageRes.json();
        setPages(d.pages || []);
      }
      if (userProfile.role === 'proprietaire') {
        const teamRes = await authFetch('/api/admin/equipe');
        if (teamRes.ok) {
          const d = await teamRes.json();
          setMembres(d.membres || []);
        }
      }
    } catch (err) {
      console.error('Admin load failed:', err);
      flash('err', 'Erreur lors du chargement des données d’administration.');
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFbUser(u);
      setAuthError(null);
      if (!u) {
        setAppUser(null);
        setAuthLoading(false);
        return;
      }
      try {
        const res = await authFetch('/api/auth/me');
        const data = await res.json();
        if (!res.ok) {
          setAuthError(data?.error || 'Impossible de vérifier votre compte.');
          setAppUser(null);
        } else {
          setAppUser(data.user);
          await loadWorkspace(data.user);
        }
      } catch {
        setAuthError('Erreur de connexion au serveur.');
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, [loadWorkspace]);

  useEffect(() => {
    const found = pages.find((p) => p.slug === editingPageSlug);
    if (found) {
      setEditPageTitre(found.titre);
      setEditPageContenu(found.contenu);
    }
  }, [editingPageSlug, pages]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') return;
      setAuthError('Connexion Google annulée ou bloquée par le navigateur.');
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-md mx-auto px-6 py-24 text-center text-sm text-[var(--color-ink-muted)]">
        Vérification de la session…
      </div>
    );
  }

  if (!fbUser || !appUser) {
    return (
      <section className="max-w-md mx-auto px-6 py-20">
        <div className="border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] p-8 space-y-5">
          <div className="space-y-1.5">
            <Shield className="w-6 h-6 text-[var(--color-accent)]" strokeWidth={1.75} />
            <h1 className="text-2xl font-semibold text-[var(--color-ink)]">Administration</h1>
            <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
              Espace réservé à l’équipe Tendo Multiservices pour la gestion du catalogue, des
              stocks, des zones de livraison et des commandes.
            </p>
          </div>
          {authError && (
            <div role="alert" className="p-3 rounded-md bg-red-50 border border-red-200 text-red-800 text-xs">
              {authError}
            </div>
          )}
          <button
            type="button"
            onClick={handleSignIn}
            className="w-full py-3 px-5 rounded-md bg-[var(--color-ink)] text-white text-sm font-semibold hover:bg-[var(--color-accent-hover)] transition-colors"
          >
            Se connecter avec Google
          </button>
          <p className="text-xs text-[var(--color-ink-muted)]">
            Le contrôle des rôles (propriétaire, administrateur, équipe) est appliqué côté serveur
            sur chaque requête.
          </p>
        </div>
      </section>
    );
  }

  if (appUser.role === 'lecteur') {
    return (
      <section className="max-w-lg mx-auto px-6 py-20">
        <div className="border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] p-8 space-y-4">
          <h1 className="text-xl font-semibold text-[var(--color-ink)]">
            Accès en attente d’autorisation
          </h1>
          <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
            Votre compte (<strong className="text-[var(--color-ink)]">{appUser.email}</strong>) est
            connecté, mais aucun rôle d’administration ne lui est encore attribué. Demandez au
            propriétaire de vous accorder les droits depuis l’onglet Équipe.
          </p>
          <button
            type="button"
            onClick={() => logOut()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-[var(--color-line)] rounded-md hover:bg-[var(--color-surface-muted)]"
          >
            <LogOut className="w-4 h-4" /> Se déconnecter
          </button>
        </div>
      </section>
    );
  }

  const canManageCatalog = appUser.role === 'proprietaire' || appUser.role === 'administrateur';
  const isOwner = appUser.role === 'proprietaire';
  const selectedCmd = commandes.find((c) => c.id === selectedCmdId) || null;

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard; show: boolean }> = [
    { id: 'apercu', label: 'Aperçu', icon: LayoutDashboard, show: true },
    { id: 'commandes', label: 'Commandes', icon: ClipboardList, show: true },
    { id: 'catalogue', label: 'Catalogue', icon: Package, show: canManageCatalog },
    { id: 'stocks', label: 'Stocks & journal', icon: Boxes, show: true },
    { id: 'zones', label: 'Zones livraison', icon: MapPin, show: canManageCatalog },
    { id: 'pages', label: 'Pages d’info', icon: FileText, show: canManageCatalog },
    { id: 'equipe', label: 'Équipe & rôles', icon: Users, show: isOwner },
  ];

  // Actions
  const handleReleaseExpired = async () => {
    const res = await authFetch('/api/admin/commandes/liberer-expirees', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      flash('err', data?.error || 'Échec de la libération.');
      return;
    }
    flash('ok', `${data.liberees} réservation(s) expirée(s) libérée(s).`);
    await loadWorkspace(appUser);
    onPublicDataChanged();
  };

  const handleUpdateOrderStatus = async (cmdId: number, nouveauStatut: string) => {
    const res = await authFetch(`/api/admin/commandes/${cmdId}/statut`, {
      method: 'PATCH',
      body: JSON.stringify({ nouveauStatut, commentaire: statusNote }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash('err', data?.error || 'Changement de statut refusé.');
      return;
    }
    setStatusNote('');
    flash('ok', `Statut mis à jour : ${LIBELLES_STATUT[nouveauStatut] || nouveauStatut}.`);
    await loadWorkspace(appUser);
    onPublicDataChanged();
  };

  const handleVerifyPayment = async (cmdId: number, statut: 'verifie' | 'rembourse') => {
    const res = await authFetch(`/api/admin/commandes/${cmdId}/paiement`, {
      method: 'POST',
      body: JSON.stringify({ statut, referenceExterne: payRef, note: payNote }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash('err', data?.error || 'Impossible d’enregistrer le paiement.');
      return;
    }
    setPayRef('');
    setPayNote('');
    flash('ok', statut === 'verifie' ? 'Paiement vérifié et enregistré.' : 'Paiement marqué remboursé.');
    await loadWorkspace(appUser);
  };

  const handleStockMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/stocks/mouvement', {
      method: 'POST',
      body: JSON.stringify({
        varianteId: mvVarId,
        type: mvType,
        quantite: Number(mvQty),
        motif: mvMotif,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash('err', data?.error || 'Mouvement refusé.');
      return;
    }
    setMvMotif('');
    flash('ok', 'Mouvement de stock enregistré et journalisé.');
    await loadWorkspace(appUser);
    onPublicDataChanged();
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const prixCentimes = Math.round(Number(npPrix.replace(',', '.')) * 100);
    if (!Number.isFinite(prixCentimes) || prixCentimes <= 0) {
      flash('err', 'Prix unitaire invalide.');
      return;
    }
    const res = await authFetch('/api/admin/produits', {
      method: 'POST',
      body: JSON.stringify({
        nom: npNom,
        categorieId: npCat,
        descriptionCourte: npDesc,
        description: npDesc,
        matiere: npMatiere,
        publie: true,
        vedette: false,
        imageUrl: npImage,
        imageAlt: npNom,
        varianteInitiale: {
          sku: npSku,
          nom: npVarNom,
          taille: 'Standard',
          couleur: 'Blanc',
          couleurHex: '#F7F7F5',
          prixUnitaireCentimes: prixCentimes,
          stockPhysique: Math.max(0, Number(npStock) || 0),
          seuilAlerte: 10,
        },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash('err', data?.error || 'Impossible de créer le produit.');
      return;
    }
    setShowNewProd(false);
    setNpNom('');
    setNpDesc('');
    setNpSku('');
    flash('ok', 'Produit créé et publié dans le catalogue.');
    await loadWorkspace(appUser);
    onPublicDataChanged();
  };

  const handleToggleProductPublie = async (p: ProduitDTO) => {
    const res = await authFetch(`/api/admin/produits/${p.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ publie: !p.publie }),
    });
    if (!res.ok) {
      flash('err', 'Impossible de modifier la visibilité.');
      return;
    }
    flash('ok', !p.publie ? 'Produit publié.' : 'Produit masqué de la boutique.');
    await loadWorkspace(appUser);
    onPublicDataChanged();
  };

  const handleAddTier = async (e: React.FormEvent) => {
    e.preventDefault();
    const prixCentimes = Math.round(Number(tierForm.prix.replace(',', '.')) * 100);
    const res = await authFetch('/api/admin/paliers', {
      method: 'POST',
      body: JSON.stringify({
        varianteId: tierForm.varianteId,
        quantiteMin: Number(tierForm.qte),
        prixUnitaireCentimes: prixCentimes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash('err', data?.error || 'Palier invalide.');
      return;
    }
    setTierForm({ varianteId: 0, qte: '10', prix: '' });
    flash('ok', 'Palier dégressif enregistré.');
    await loadWorkspace(appUser);
    onPublicDataChanged();
  };

  const handleDeleteTier = async (tierId: number) => {
    const res = await authFetch(`/api/admin/paliers/${tierId}`, { method: 'DELETE' });
    if (!res.ok) {
      flash('err', 'Suppression impossible.');
      return;
    }
    flash('ok', 'Palier supprimé.');
    await loadWorkspace(appUser);
    onPublicDataChanged();
  };

  const handleUpdateZone = async (z: ZoneLivraisonDTO, patch: Partial<ZoneLivraisonDTO>) => {
    const res = await authFetch(`/api/admin/zones/${z.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      flash('err', 'Modification de zone refusée.');
      return;
    }
    flash('ok', 'Zone mise à jour.');
    await loadWorkspace(appUser);
    onPublicDataChanged();
  };

  const handleCreateZone = async (e: React.FormEvent) => {
    e.preventDefault();
    const fraisCentimes = Math.round(Number(newZoneFrais.replace(',', '.')) * 100);
    const res = await authFetch('/api/admin/zones', {
      method: 'POST',
      body: JSON.stringify({
        code: newZoneCode,
        nom: newZoneNom,
        delaiEstime: newZoneDelai,
        fraisCentimes: Math.max(0, fraisCentimes || 0),
        estRetrait: false,
        actif: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash('err', data?.error || 'Impossible de créer la zone.');
      return;
    }
    setNewZoneNom('');
    setNewZoneCode('');
    flash('ok', 'Nouvelle zone créée.');
    await loadWorkspace(appUser);
    onPublicDataChanged();
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch(`/api/admin/pages/${editingPageSlug}`, {
      method: 'PATCH',
      body: JSON.stringify({ titre: editPageTitre, contenu: editPageContenu }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash('err', data?.error || 'Enregistrement refusé.');
      return;
    }
    flash('ok', 'Page d’information enregistrée.');
    await loadWorkspace(appUser);
    onPublicDataChanged();
  };

  const handleUpdateRole = async (m: AppUserDTO, role: AppUserDTO['role']) => {
    const res = await authFetch(`/api/admin/equipe/${m.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash('err', data?.error || 'Modification refusée.');
      return;
    }
    flash('ok', `Rôle mis à jour pour ${m.email}.`);
    await loadWorkspace(appUser);
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] p-4 space-y-5">
          <div className="pb-4 border-b border-[var(--color-line)]">
            <p className="text-sm font-semibold text-[var(--color-ink)] truncate">{appUser.nom}</p>
            <p className="text-xs text-[var(--color-ink-muted)] truncate">{appUser.email}</p>
            <p className="text-xs font-medium text-[var(--color-accent)] mt-1">
              {LIBELLES_ROLE[appUser.role]}
            </p>
          </div>

          <nav aria-label="Menu administration" className="space-y-1">
            {navItems
              .filter((n) => n.show)
              .map((n) => {
                const Icon = n.icon;
                const active = tab === n.id;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setTab(n.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold'
                        : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {n.label}
                  </button>
                );
              })}
          </nav>

          <div className="pt-4 border-t border-[var(--color-line)] space-y-2">
            <button
              type="button"
              onClick={() => loadWorkspace(appUser)}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded-md hover:bg-[var(--color-surface-muted)]"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Actualiser
            </button>
            <button
              type="button"
              onClick={() => logOut()}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-[var(--color-ink-muted)] hover:text-red-700 rounded-md hover:bg-red-50"
            >
              <LogOut className="w-3.5 h-3.5" /> Déconnexion
            </button>
          </div>
        </aside>

        {/* Main workspace */}
        <div className="lg:col-span-9 space-y-6">
          {feedback && (
            <div
              role="status"
              className={`p-3.5 rounded-md border text-sm ${
                feedback.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Aperçu */}
          {tab === 'apercu' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-[var(--color-ink)]">Tableau de bord</h1>
                <button
                  type="button"
                  onClick={handleReleaseExpired}
                  className="px-4 py-2 text-xs font-medium rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] whitespace-nowrap"
                >
                  Libérer les réservations expirées (&gt; 24 h)
                </button>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Commandes totales', val: stats.commandesTotal },
                  { label: 'Paiements à vérifier', val: stats.enAttentePaiement },
                  { label: 'À préparer / confirmer', val: stats.aPreparer },
                  { label: 'Alertes stock bas', val: stats.alertesStock },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="p-5 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)]"
                  >
                    <p className="text-xs text-[var(--color-ink-muted)]">{k.label}</p>
                    <p className="text-2xl font-semibold font-mono tabular-nums text-[var(--color-ink)] mt-2">
                      {k.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="p-6 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    Chiffre d’affaires encaissé (paiements vérifiés)
                  </p>
                  <p className="text-3xl font-semibold font-mono tabular-nums text-[var(--color-ink)] mt-1">
                    {formaterPrix(stats.caVerifieCentimes)}
                  </p>
                </div>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  {stats.totalReferences} variantes actives au catalogue
                </p>
              </div>
            </div>
          )}

          {/* Commandes */}
          {tab === 'commandes' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-[var(--color-ink)]">Commandes</h1>
                <button
                  type="button"
                  onClick={handleReleaseExpired}
                  className="px-3.5 py-2 text-xs font-medium rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)]"
                >
                  Purger réservations &gt; 24 h
                </button>
              </div>

              <div className="overflow-x-auto border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-line)] bg-[var(--color-canvas)] text-xs text-[var(--color-ink-muted)]">
                      <th className="py-3 px-4 text-left font-medium">Référence</th>
                      <th className="py-3 px-4 text-left font-medium">Client</th>
                      <th className="py-3 px-4 text-left font-medium">Mode</th>
                      <th className="py-3 px-4 text-left font-medium">Statut</th>
                      <th className="py-3 px-4 text-left font-medium">Paiement</th>
                      <th className="py-3 px-4 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-line)]">
                    {commandes.map((c) => (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedCmdId(c.id)}
                        className={`cursor-pointer transition-colors ${
                          selectedCmdId === c.id
                            ? 'bg-[var(--color-accent-soft)]'
                            : 'hover:bg-[var(--color-canvas)]'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-xs font-medium whitespace-nowrap">
                          {c.reference}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-[var(--color-ink)]">{c.client.nom}</p>
                          <p className="text-xs text-[var(--color-ink-muted)]">{c.client.telephone}</p>
                        </td>
                        <td className="py-3 px-4 text-xs capitalize whitespace-nowrap">
                          {c.modeReception}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                          {LIBELLES_STATUT[c.statutCommande] || c.statutCommande}
                        </td>
                        <td
                          className={`py-3 px-4 text-xs font-medium whitespace-nowrap ${
                            c.statutPaiement === 'verifie'
                              ? 'text-emerald-700'
                              : c.statutPaiement === 'rembourse'
                                ? 'text-amber-700'
                                : 'text-[var(--color-ink-muted)]'
                          }`}
                        >
                          {LIBELLES_PAIEMENT[c.statutPaiement] || c.statutPaiement}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {formaterPrix(c.totalCentimes)}
                        </td>
                      </tr>
                    ))}
                    {commandes.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[var(--color-ink-muted)]">
                          Aucune commande enregistrée pour le moment.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {selectedCmd && (
                <div className="border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] p-6 space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--color-line)]">
                    <div>
                      <h2 className="text-lg font-semibold font-mono text-[var(--color-ink)]">
                        {selectedCmd.reference}
                      </h2>
                      <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                        {selectedCmd.client.nom} · {selectedCmd.client.email} ·{' '}
                        {selectedCmd.client.telephone}
                      </p>
                      <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                        {selectedCmd.zone.nom}
                        {selectedCmd.adresse
                          ? ` — ${selectedCmd.adresse.ligne1}, ${selectedCmd.adresse.codePostal} ${selectedCmd.adresse.ville}`
                          : ''}
                      </p>
                    </div>
                    <p className="text-xl font-semibold font-mono tabular-nums">
                      {formaterPrix(selectedCmd.totalCentimes)}
                    </p>
                  </div>

                  {/* Vérification paiement */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                        Paiement ({LIBELLES_METHODE[selectedCmd.methodePaiement]})
                      </h3>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        État actuel :{' '}
                        <strong className="text-[var(--color-ink)]">
                          {LIBELLES_PAIEMENT[selectedCmd.statutPaiement]}
                        </strong>
                      </p>
                      <input
                        placeholder="Référence transaction / reçu (ex. VIR-4821)"
                        value={payRef}
                        onChange={(e) => setPayRef(e.target.value)}
                        className="w-full h-9 px-3 text-xs rounded-md border border-[var(--color-line)] bg-[var(--color-canvas)]"
                      />
                      <input
                        placeholder="Note interne (optionnel)"
                        value={payNote}
                        onChange={(e) => setPayNote(e.target.value)}
                        className="w-full h-9 px-3 text-xs rounded-md border border-[var(--color-line)] bg-[var(--color-canvas)]"
                      />
                      <div className="flex gap-2">
                        {selectedCmd.statutPaiement !== 'verifie' && (
                          <button
                            type="button"
                            onClick={() => handleVerifyPayment(selectedCmd.id, 'verifie')}
                            className="px-3.5 py-2 text-xs font-semibold rounded-md bg-emerald-700 text-white hover:bg-emerald-800"
                          >
                            Marquer paiement vérifié
                          </button>
                        )}
                        {selectedCmd.statutPaiement === 'verifie' && (
                          <button
                            type="button"
                            onClick={() => handleVerifyPayment(selectedCmd.id, 'rembourse')}
                            className="px-3.5 py-2 text-xs font-medium rounded-md border border-amber-300 text-amber-800 hover:bg-amber-50"
                          >
                            Marquer remboursé
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                        Transition de statut ({selectedCmd.modeReception})
                      </h3>
                      <input
                        placeholder="Commentaire historique (optionnel)"
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                        className="w-full h-9 px-3 text-xs rounded-md border border-[var(--color-line)] bg-[var(--color-canvas)]"
                      />
                      <div className="flex flex-wrap gap-2">
                        {(selectedCmd.modeReception === 'retrait'
                          ? [...STATUTS_RETRAIT, 'annulee']
                          : [...STATUTS_LIVRAISON, 'annulee']
                        ).map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={
                              selectedCmd.statutCommande === st ||
                              selectedCmd.statutCommande === 'annulee'
                            }
                            onClick={() => handleUpdateOrderStatus(selectedCmd.id, st)}
                            className={`px-3 py-1.5 text-xs rounded-md border transition-colors ${
                              selectedCmd.statutCommande === st
                                ? 'bg-[var(--color-accent)] border-[var(--color-accent)] text-white font-semibold'
                                : st === 'annulee'
                                  ? 'border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-40'
                                  : 'border-[var(--color-line)] bg-[var(--color-canvas)] hover:border-[var(--color-ink)] disabled:opacity-40'
                            }`}
                          >
                            {LIBELLES_STATUT[st]}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[var(--color-line)] space-y-2">
                    <h3 className="text-xs font-semibold text-[var(--color-ink)]">Articles</h3>
                    <ul className="text-xs space-y-1">
                      {selectedCmd.lignes.map((l) => (
                        <li key={l.id} className="flex justify-between font-mono tabular-nums">
                          <span className="font-sans">
                            {l.quantite} × {l.produitNom} ({l.varianteNom})
                          </span>
                          <span>{formaterPrix(l.totalLigneCentimes)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Catalogue */}
          {tab === 'catalogue' && canManageCatalog && (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-[var(--color-ink)]">
                  Catalogue & tarifs de gros
                </h1>
                <button
                  type="button"
                  onClick={() => setShowNewProd((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)]"
                >
                  <Plus className="w-4 h-4" /> Nouveau produit
                </button>
              </div>

              {showNewProd && (
                <form
                  onSubmit={handleCreateProduct}
                  className="p-5 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] grid grid-cols-1 sm:grid-cols-2 gap-4"
                >
                  <input
                    required
                    placeholder="Nom du produit *"
                    value={npNom}
                    onChange={(e) => setNpNom(e.target.value)}
                    className="h-10 px-3 text-sm border border-[var(--color-line)] rounded-md"
                  />
                  <select
                    value={npCat}
                    onChange={(e) => setNpCat(Number(e.target.value))}
                    className="h-10 px-3 text-sm border border-[var(--color-line)] rounded-md bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nom}
                      </option>
                    ))}
                  </select>
                  <input
                    placeholder="Description courte"
                    value={npDesc}
                    onChange={(e) => setNpDesc(e.target.value)}
                    className="sm:col-span-2 h-10 px-3 text-sm border border-[var(--color-line)] rounded-md"
                  />
                  <input
                    placeholder="Matière"
                    value={npMatiere}
                    onChange={(e) => setNpMatiere(e.target.value)}
                    className="h-10 px-3 text-sm border border-[var(--color-line)] rounded-md"
                  />
                  <input
                    placeholder="URL image (/src/assets/... ou https://...)"
                    value={npImage}
                    onChange={(e) => setNpImage(e.target.value)}
                    className="h-10 px-3 text-sm border border-[var(--color-line)] rounded-md"
                  />
                  <input
                    required
                    placeholder="SKU variante initiale *"
                    value={npSku}
                    onChange={(e) => setNpSku(e.target.value)}
                    className="h-10 px-3 text-sm font-mono border border-[var(--color-line)] rounded-md"
                  />
                  <input
                    required
                    placeholder="Libellé variante *"
                    value={npVarNom}
                    onChange={(e) => setNpVarNom(e.target.value)}
                    className="h-10 px-3 text-sm border border-[var(--color-line)] rounded-md"
                  />
                  <input
                    required
                    placeholder="Prix unitaire HTG (ex. 500.00)"
                    value={npPrix}
                    onChange={(e) => setNpPrix(e.target.value)}
                    className="h-10 px-3 text-sm font-mono border border-[var(--color-line)] rounded-md"
                  />
                  <input
                    required
                    type="number"
                    min={0}
                    placeholder="Stock initial"
                    value={npStock}
                    onChange={(e) => setNpStock(e.target.value)}
                    className="h-10 px-3 text-sm font-mono border border-[var(--color-line)] rounded-md"
                  />
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewProd(false)}
                      className="px-4 py-2 text-xs font-medium border border-[var(--color-line)] rounded-md"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold bg-[var(--color-accent)] text-white rounded-md"
                    >
                      Créer et publier
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-4">
                {produits.map((p) => (
                  <div
                    key={p.id}
                    className="border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-semibold text-[var(--color-ink)]">{p.nom}</h2>
                        <p className="text-xs text-[var(--color-ink-muted)]">
                          {p.categorieNom} · {p.variantes.length} variante(s) ·{' '}
                          {p.publie ? 'Publié' : 'Masqué'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleProductPublie(p)}
                        className="px-3 py-1.5 text-xs font-medium border border-[var(--color-line)] rounded-md hover:bg-[var(--color-surface-muted)]"
                      >
                        {p.publie ? 'Masquer' : 'Publier'}
                      </button>
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-[var(--color-line)]">
                      {p.variantes.map((v) => (
                        <div key={v.id} className="text-xs space-y-1.5 py-2 border-b last:border-b-0 border-[var(--color-line)]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-medium text-[var(--color-ink)]">
                              {v.nom} · <span className="font-mono text-[var(--color-ink-muted)]">{v.sku}</span>
                            </span>
                            <span className="font-mono tabular-nums">
                              Base : {formaterPrix(v.prixUnitaireCentimes)} · Dispo :{' '}
                              {v.stockDisponible}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3">
                            {v.paliers.map((t) => (
                              <span
                                key={t.id}
                                className="inline-flex items-center gap-1.5 font-mono text-[var(--color-accent)]"
                              >
                                {t.quantiteMin}+ : {formaterPrix(t.prixUnitaireCentimes)}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTier(t.id)}
                                  aria-label="Supprimer ce palier"
                                  className="text-[var(--color-ink-muted)] hover:text-red-700"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                            <button
                              type="button"
                              onClick={() =>
                                setTierForm({
                                  varianteId: v.id,
                                  qte: '12',
                                  prix: ((v.prixUnitaireCentimes * 0.85) / 100).toFixed(2),
                                })
                              }
                              className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] underline"
                            >
                              + palier
                            </button>
                          </div>

                          {tierForm.varianteId === v.id && (
                            <form onSubmit={handleAddTier} className="flex flex-wrap items-center gap-2 pt-2">
                              <input
                                type="number"
                                min={2}
                                required
                                value={tierForm.qte}
                                onChange={(e) => setTierForm({ ...tierForm, qte: e.target.value })}
                                placeholder="Qté min"
                                className="w-20 h-8 px-2 border border-[var(--color-line)] rounded font-mono"
                              />
                              <input
                                required
                                value={tierForm.prix}
                                onChange={(e) => setTierForm({ ...tierForm, prix: e.target.value })}
                                placeholder="Prix HTG"
                                className="w-24 h-8 px-2 border border-[var(--color-line)] rounded font-mono"
                              />
                              <button
                                type="submit"
                                className="h-8 px-3 bg-[var(--color-accent)] text-white rounded font-medium"
                              >
                                Enregistrer
                              </button>
                              <button
                                type="button"
                                onClick={() => setTierForm({ varianteId: 0, qte: '10', prix: '' })}
                                className="h-8 px-2 text-[var(--color-ink-muted)]"
                              >
                                Annuler
                              </button>
                            </form>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Stocks & journal */}
          {tab === 'stocks' && (
            <div className="space-y-6">
              <h1 className="text-2xl font-semibold text-[var(--color-ink)]">
                Stocks & journal des mouvements
              </h1>

              {canManageCatalog && (
                <form
                  onSubmit={handleStockMovement}
                  className="p-5 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                      Variante
                    </label>
                    <select
                      value={mvVarId}
                      onChange={(e) => setMvVarId(Number(e.target.value))}
                      className="w-full h-10 px-2.5 text-xs border border-[var(--color-line)] rounded-md bg-[var(--color-canvas)]"
                    >
                      {stocks.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.sku} — {s.produitNom} ({s.stockPhysique} phys.)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                      Type
                    </label>
                    <select
                      value={mvType}
                      onChange={(e) => setMvType(e.target.value as 'entree' | 'sortie' | 'correction')}
                      className="w-full h-10 px-2.5 text-xs border border-[var(--color-line)] rounded-md bg-[var(--color-canvas)]"
                    >
                      <option value="entree">Entrée (+)</option>
                      <option value="sortie">Sortie (−)</option>
                      <option value="correction">Correction (=)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                      Quantité
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={mvQty}
                      onChange={(e) => setMvQty(e.target.value)}
                      className="w-full h-10 px-2.5 text-xs font-mono border border-[var(--color-line)] rounded-md bg-[var(--color-canvas)]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                      Motif *
                    </label>
                    <input
                      required
                      minLength={3}
                      placeholder="Réassort lot 4"
                      value={mvMotif}
                      onChange={(e) => setMvMotif(e.target.value)}
                      className="w-full h-10 px-2.5 text-xs border border-[var(--color-line)] rounded-md bg-[var(--color-canvas)]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full h-10 text-xs font-semibold rounded-md bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)]"
                    >
                      Enregistrer
                    </button>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-line)] bg-[var(--color-canvas)] text-xs text-[var(--color-ink-muted)]">
                      <th className="py-3 px-4 text-left font-medium">SKU</th>
                      <th className="py-3 px-4 text-left font-medium">Produit / Variante</th>
                      <th className="py-3 px-4 text-right font-medium">Physique</th>
                      <th className="py-3 px-4 text-right font-medium">Réservé</th>
                      <th className="py-3 px-4 text-right font-medium">Disponible</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-line)]">
                    {stocks.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 px-4 font-mono text-xs">{s.sku}</td>
                        <td className="py-2.5 px-4 text-xs">
                          <span className="font-medium text-[var(--color-ink)]">{s.produitNom}</span>{' '}
                          · {s.nom}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                          {s.stockPhysique}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-[var(--color-ink-muted)]">
                          {s.stockReserve}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono tabular-nums text-xs font-semibold ${
                            s.stockDisponible <= s.seuilAlerte
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {s.stockDisponible}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3">
                <h2 className="text-base font-semibold text-[var(--color-ink)]">
                  Journal des mouvements récents
                </h2>
                <div className="overflow-x-auto border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)]">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[var(--color-line)] bg-[var(--color-canvas)] text-[var(--color-ink-muted)]">
                        <th className="py-2.5 px-3 text-left font-medium">Date</th>
                        <th className="py-2.5 px-3 text-left font-medium">Type</th>
                        <th className="py-2.5 px-3 text-left font-medium">SKU</th>
                        <th className="py-2.5 px-3 text-right font-medium">Qté</th>
                        <th className="py-2.5 px-3 text-right font-medium">Phys.</th>
                        <th className="py-2.5 px-3 text-right font-medium">Rés.</th>
                        <th className="py-2.5 px-3 text-left font-medium">Motif / auteur</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-line)]">
                      {mouvements.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                            {formaterDateHeure(m.createdAt)}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {LIBELLES_MOUVEMENT[m.type] || m.type}
                          </td>
                          <td className="py-2 px-3 font-mono whitespace-nowrap">{m.sku}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{m.quantite}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[var(--color-ink-muted)]">
                            {m.stockPhysiqueAvant}→{m.stockPhysiqueApres}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[var(--color-ink-muted)]">
                            {m.stockReserveAvant}→{m.stockReserveApres}
                          </td>
                          <td className="py-2 px-3">
                            {m.motif}
                            {m.utilisateurEmail ? ` (${m.utilisateurEmail})` : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Zones de livraison */}
          {tab === 'zones' && canManageCatalog && (
            <div className="space-y-6">
              <h1 className="text-2xl font-semibold text-[var(--color-ink)]">
                Zones de livraison & retrait
              </h1>

              <div className="space-y-3">
                {zones.map((z) => (
                  <div
                    key={z.id}
                    className="p-4 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[var(--color-ink)]">
                        {z.nom} · <span className="font-mono text-xs text-[var(--color-ink-muted)]">{z.code}</span>
                      </p>
                      <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                        Délai : {z.delaiEstime} · Frais : {formaterPrix(z.fraisCentimes)}
                        {z.gratuitDesCentimes !== null
                          ? ` · offert dès ${formaterPrix(z.gratuitDesCentimes)}`
                          : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateZone(z, { actif: !z.actif })}
                      className="px-3 py-1.5 text-xs font-medium border border-[var(--color-line)] rounded-md hover:bg-[var(--color-surface-muted)]"
                    >
                      {z.actif ? 'Désactiver' : 'Activer'}
                    </button>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleCreateZone}
                className="p-5 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
              >
                <input
                  required
                  placeholder="Code (ex. ZONE_SUD)"
                  value={newZoneCode}
                  onChange={(e) => setNewZoneCode(e.target.value)}
                  className="h-10 px-3 text-xs font-mono border border-[var(--color-line)] rounded-md"
                />
                <input
                  required
                  placeholder="Nom de la zone"
                  value={newZoneNom}
                  onChange={(e) => setNewZoneNom(e.target.value)}
                  className="h-10 px-3 text-xs border border-[var(--color-line)] rounded-md"
                />
                <input
                  required
                  placeholder="Délai (ex. 48–72 h)"
                  value={newZoneDelai}
                  onChange={(e) => setNewZoneDelai(e.target.value)}
                  className="h-10 px-3 text-xs border border-[var(--color-line)] rounded-md"
                />
                <div className="flex gap-2">
                  <input
                    required
                    placeholder="Frais HTG"
                    value={newZoneFrais}
                    onChange={(e) => setNewZoneFrais(e.target.value)}
                    className="w-24 h-10 px-2.5 text-xs font-mono border border-[var(--color-line)] rounded-md"
                  />
                  <button
                    type="submit"
                    className="flex-1 h-10 px-3 text-xs font-semibold bg-[var(--color-accent)] text-white rounded-md"
                  >
                    Ajouter
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Pages modifiables (F14) */}
          {tab === 'pages' && canManageCatalog && (
            <div className="space-y-6">
              <h1 className="text-2xl font-semibold text-[var(--color-ink)]">
                Pages d’information modifiables
              </h1>

              <div className="flex flex-wrap gap-2">
                {pages.map((p) => (
                  <button
                    key={p.slug}
                    type="button"
                    onClick={() => setEditingPageSlug(p.slug)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border ${
                      editingPageSlug === p.slug
                        ? 'bg-[var(--color-ink)] text-white border-[var(--color-ink)]'
                        : 'bg-[var(--color-surface)] border-[var(--color-line)] text-[var(--color-ink)]'
                    }`}
                  >
                    {p.slug}
                  </button>
                ))}
              </div>

              <form
                onSubmit={handleSavePage}
                className="p-6 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] space-y-4"
              >
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                    Titre de la page
                  </label>
                  <input
                    required
                    value={editPageTitre}
                    onChange={(e) => setEditPageTitre(e.target.value)}
                    className="w-full h-11 px-3.5 text-sm border border-[var(--color-line)] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                    Contenu
                  </label>
                  <textarea
                    required
                    rows={12}
                    value={editPageContenu}
                    onChange={(e) => setEditPageContenu(e.target.value)}
                    className="w-full p-3.5 text-sm leading-relaxed border border-[var(--color-line)] rounded-md"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-semibold bg-[var(--color-accent)] text-white rounded-md hover:bg-[var(--color-accent-hover)]"
                >
                  Enregistrer les modifications
                </button>
              </form>
            </div>
          )}

          {/* Équipe & rôles (proprietaire uniquement) */}
          {tab === 'equipe' && isOwner && (
            <div className="space-y-6">
              <h1 className="text-2xl font-semibold text-[var(--color-ink)]">Équipe & rôles</h1>
              <div className="overflow-x-auto border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-line)] bg-[var(--color-canvas)] text-xs text-[var(--color-ink-muted)]">
                      <th className="py-3 px-4 text-left font-medium">Membre</th>
                      <th className="py-3 px-4 text-left font-medium">Rôle</th>
                      <th className="py-3 px-4 text-right font-medium">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-line)]">
                    {membres.map((m) => (
                      <tr key={m.id}>
                        <td className="py-3 px-4">
                          <p className="font-medium text-[var(--color-ink)]">{m.nom}</p>
                          <p className="text-xs text-[var(--color-ink-muted)]">{m.email}</p>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={m.role}
                            disabled={m.id === appUser.id}
                            onChange={(e) =>
                              handleUpdateRole(m, e.target.value as AppUserDTO['role'])
                            }
                            className="h-9 px-2.5 text-xs border border-[var(--color-line)] rounded-md bg-[var(--color-canvas)] disabled:opacity-60"
                          >
                            <option value="proprietaire">Propriétaire</option>
                            <option value="administrateur">Administrateur</option>
                            <option value="equipe">Équipe commandes</option>
                            <option value="lecteur">En attente de rôle</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right text-xs">
                          {m.actif ? 'Actif' : 'Désactivé'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
