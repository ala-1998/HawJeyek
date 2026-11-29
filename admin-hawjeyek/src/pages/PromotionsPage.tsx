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
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-black text-gray-900">Promotions</h1>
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
          className="bg-yellow-400 hover:bg-yellow-500 text-black font-bold px-5 py-2.5 rounded-xl"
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
          <table className="w-full text-sm">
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
                  <td className="px-4 py-3">
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt={p.title} className="w-16 h-12 object-cover rounded-lg" />
                    ) : (
                      <div className="w-16 h-12 bg-gray-100 rounded-lg" />
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold">{storeLabel(p)}</td>
                  <td className="px-4 py-3">
                    <div className="font-bold">{p.title}</div>
                    {p.subtitle && <div className="text-xs text-gray-500">{p.subtitle}</div>}
                  </td>
                  <td className="px-4 py-3 text-yellow-600 font-bold">{p.discountLabel || '—'}</td>
                  <td className="px-4 py-3 text-xs text-gray-500">
                    {p.startsAt ? new Date(p.startsAt).toLocaleDateString('fr-FR') : '—'} → {p.endsAt ? new Date(p.endsAt).toLocaleDateString('fr-FR') : '∞'}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded-lg text-xs font-bold ${p.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {p.isActive ? 'Actif' : 'Inactif'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button onClick={() => toggleActive(p)} className="text-xs font-semibold text-blue-600 hover:underline">
                      {p.isActive ? 'Désactiver' : 'Activer'}
                    </button>
                    <button onClick={() => openEdit(p)} className="text-xs font-semibold text-yellow-600 hover:underline">
                      Modifier
                    </button>
                    <button onClick={() => handleDelete(p._id)} className="text-xs font-semibold text-red-600 hover:underline">
                      Supprimer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 overflow-y-auto" onClick={() => !saving && setShowModal(false)}>
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 space-y-4 my-8" onClick={(e) => e.stopPropagation()}>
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

            <div className="grid grid-cols-2 gap-3">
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

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => !saving && setShowModal(false)} className="px-4 py-2 rounded-lg border border-gray-200 font-semibold" disabled={saving}>Annuler</button>
              <button onClick={handleSave} disabled={saving} className="px-5 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-black font-bold disabled:opacity-50">
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}