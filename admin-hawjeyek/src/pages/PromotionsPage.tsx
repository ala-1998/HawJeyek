import { useEffect, useState } from 'react';
import type {
  Promotion,
  PromotionInput,
  StoreOption,
} from '../api/promotions.api';
import {
  fetchPromotions,
  fetchRestaurants,
  createPromotion,
  updatePromotion,
  deletePromotion,
} from '../api/promotions.api';
import ImageUpload from '../components/ImageUpload';
import { getErrorMessage } from '../api/errorMessage';

const emptyForm: PromotionInput = {
  storeId: '',
  title: '',
  subtitle: '',
  imageUrl: '',
  discountLabel: '',
  startsAt: null,
  endsAt: null,
  isActive: true,
};

function storeLabel(p: Promotion): string {
  if (typeof p.storeId === 'string') return p.storeId;
  return p.storeId?.name ?? '—';
}

export default function PromotionsPage() {
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [restaurants, setRestaurants] = useState<StoreOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<PromotionInput>(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [promos, rests] = await Promise.all([
        fetchPromotions(),
        fetchRestaurants(),
      ]);
      setPromotions(promos);
      setRestaurants(rests);
      if (rests.length === 0) {
        setError("Attention : Aucun restaurant trouvé en base de données. Ajoutez-en un d'abord.");
      }
    } catch (e: unknown) {
      console.error(e);
      const msg = getErrorMessage(e, 'Erreur chargement');
      setError(`Erreur API : ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;

    Promise.all([fetchPromotions(), fetchRestaurants()])
      .then(([promos, rests]) => {
        if (!active) return;
        setPromotions(promos);
        setRestaurants(rests);
        if (rests.length === 0) {
          setError("Attention : Aucun restaurant trouvé en base de données. Ajoutez-en un d'abord.");
        }
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        console.error(loadError);
        setError(`Erreur API : ${getErrorMessage(loadError, 'Erreur chargement')}`);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...emptyForm, storeId: restaurants[0]?._id ?? '' });
    setError('');
    setShowModal(true);
  };

  const openEdit = (p: Promotion) => {
    setEditingId(p._id);
    setForm({
      storeId: typeof p.storeId === 'string' ? p.storeId : p.storeId?._id ?? '',
      title: p.title,
      subtitle: p.subtitle ?? '',
      imageUrl: p.imageUrl ?? '',
      discountLabel: p.discountLabel ?? '',
      startsAt: p.startsAt ?? null,
      endsAt: p.endsAt ?? null,
      isActive: p.isActive,
    });
    setError('');
    setShowModal(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      if (!form.storeId) {
        setError('Choisissez un restaurant.');
        setSaving(false);
        return;
      }
      if (!form.title.trim()) {
        setError('Titre obligatoire.');
        setSaving(false);
        return;
      }
      if (editingId) {
        await updatePromotion(editingId, form);
      } else {
        await createPromotion(form);
      }
      setShowModal(false);
      await load();
    } catch (e: unknown) {
      setError(getErrorMessage(e, 'Erreur sauvegarde'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cette promotion ?')) return;
    try {
      await deletePromotion(id);
      await load();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Erreur suppression');
    }
  };

  const toggleActive = async (p: Promotion) => {
    try {
      await updatePromotion(p._id, { isActive: !p.isActive });
      await load();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Erreur');
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-gray-900 md:text-3xl">Promotions</h1>
          <p className="text-gray-500 text-sm mt-1">
            Chaque promotion est liée à un restaurant et apparaît sur sa page.
          </p>
          
          {/* ✅ AFFICHAGE DE L'ERREUR ICI */}
          {error && (
            <div className="mt-2 text-sm text-red-600 bg-red-50 p-3 rounded-lg font-semibold border border-red-200">
              {error}
            </div>
          )}
        </div>
        
        {/* ✅ BOUTON PLUS GRISÉ (on enlève le disabled) */}
        <button
          onClick={openCreate}
          className="min-h-11 w-full rounded-xl bg-yellow-400 px-5 py-2.5 font-bold text-black hover:bg-yellow-500 sm:w-auto"
        >
          + Nouvelle promotion
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-500">Chargement…</div>
      ) : promotions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
          <p className="text-gray-500">Aucune promotion pour le moment.</p>
        </div>
      ) : (
        // ... (Le reste du tableau des promotions reste identique)
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
          <table className="admin-responsive-table w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 uppercase text-xs">
              <tr>
                <th className="px-4 py-3 text-left">Image</th>
                <th className="px-4 py-3 text-left">Restaurant</th>
                <th className="px-4 py-3 text-left">Titre</th>
                <th className="px-4 py-3 text-left">Remise</th>
                <th className="px-4 py-3 text-left">Période</th>
                <th className="px-4 py-3 text-left">Statut</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {promotions.map((p) => (
                <tr key={p._id} className="border-t border-gray-100">
                  <td data-label="Image" className="px-4 py-3">
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt={p.title} className="w-16 h-12 object-cover rounded-lg" />
                    ) : (
                      <div className="w-16 h-12 bg-gray-100 rounded-lg" />
                    )}
                  </td>
                  <td data-label="Restaurant" className="px-4 py-3 font-semibold">{storeLabel(p)}</td>
                  <td data-label="Titre" className="px-4 py-3">
                    <div className="font-bold">{p.title}</div>
                    {p.subtitle && <div className="text-xs text-gray-500">{p.subtitle}</div>}
                  </td>
                  <td data-label="Remise" className="px-4 py-3 font-bold text-yellow-600">{p.discountLabel || '—'}</td>
                  <td data-label="Période" className="px-4 py-3 text-xs text-gray-500">
                    {p.startsAt ? new Date(p.startsAt).toLocaleDateString('fr-FR') : '—'} → {p.endsAt ? new Date(p.endsAt).toLocaleDateString('fr-FR') : '∞'}
                  </td>
                  <td data-label="Statut" className="px-4 py-3">
                    <span className={`px-2 py-1 rounded-lg text-xs font-bold ${p.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {p.isActive ? 'Actif' : 'Inactif'}
                    </span>
                  </td>
                  <td data-label="Actions" className="px-4 py-3 text-right">
                    <div className="flex flex-wrap gap-2">
                    <button onClick={() => toggleActive(p)} className="min-h-10 rounded-lg px-2 text-xs font-semibold text-blue-600 hover:bg-blue-50 hover:underline">
                      {p.isActive ? 'Désactiver' : 'Activer'}
                    </button>
                    <button onClick={() => openEdit(p)} className="min-h-10 rounded-lg px-2 text-xs font-semibold text-yellow-600 hover:bg-yellow-50 hover:underline">
                      Modifier
                    </button>
                    <button onClick={() => handleDelete(p._id)} className="min-h-10 rounded-lg px-2 text-xs font-semibold text-red-600 hover:bg-red-50 hover:underline">
                      Supprimer
                    </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-stretch justify-center overflow-y-auto bg-black/40 p-0 sm:items-center sm:p-4" onClick={() => !saving && setShowModal(false)}>
          <div className="min-h-[100dvh] w-full space-y-4 bg-white p-4 sm:my-8 sm:min-h-0 sm:max-h-[95vh] sm:max-w-lg sm:overflow-y-auto sm:rounded-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-black">
              {editingId ? 'Modifier la promotion' : 'Nouvelle promotion'}
            </h2>

            {error && <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg">{error}</div>}

            <div>
              <label className="text-xs font-bold text-gray-600">Restaurant *</label>
              <select
                className="w-full border border-gray-200 rounded-lg px-3 py-2 mt-1"
                value={form.storeId}
                onChange={(e) => setForm({ ...form, storeId: e.target.value })}
              >
                <option value="">— Choisir un restaurant —</option>
                {restaurants.map((r) => (
                  <option key={r._id} value={r._id}>{r.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-600">Image (optionnel)</label>
              <div className="mt-2">
                <ImageUpload value={form.imageUrl ?? ''} onChange={(url) => setForm({ ...form, imageUrl: url })} />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-600">Titre *</label>
              <input className="w-full border border-gray-200 rounded-lg px-3 py-2 mt-1" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="-30% sur les pizzas" />
            </div>

            <div>
              <label className="text-xs font-bold text-gray-600">Sous-titre</label>
              <input className="w-full border border-gray-200 rounded-lg px-3 py-2 mt-1" value={form.subtitle ?? ''} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} placeholder="Ce week-end seulement" />
            </div>

            <div>
              <label className="text-xs font-bold text-gray-600">Libellé remise (badge)</label>
              <input className="w-full border border-gray-200 rounded-lg px-3 py-2 mt-1" value={form.discountLabel ?? ''} onChange={(e) => setForm({ ...form, discountLabel: e.target.value })} placeholder="-30% / 2 DT offerts" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-gray-600">Début (optionnel)</label>
                <input type="date" className="w-full border border-gray-200 rounded-lg px-3 py-2 mt-1" value={form.startsAt?.slice(0, 10) ?? ''} onChange={(e) => setForm({ ...form, startsAt: e.target.value ? new Date(e.target.value).toISOString() : null })} />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-600">Fin (optionnel)</label>
                <input type="date" className="w-full border border-gray-200 rounded-lg px-3 py-2 mt-1" value={form.endsAt?.slice(0, 10) ?? ''} onChange={(e) => setForm({ ...form, endsAt: e.target.value ? new Date(e.target.value).toISOString() : null })} />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input id="promoActive" type="checkbox" checked={form.isActive ?? true} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              <label htmlFor="promoActive" className="text-sm font-semibold">Actif</label>
            </div>

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button onClick={() => !saving && setShowModal(false)} className="min-h-11 rounded-lg border border-gray-200 px-4 font-semibold" disabled={saving}>Annuler</button>
              <button onClick={handleSave} disabled={saving} className="min-h-11 rounded-lg bg-yellow-400 px-5 font-bold text-black hover:bg-yellow-500 disabled:opacity-50">
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}