import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, TicketCheck } from 'lucide-react';
import {
  createPromoCode,
  deactivatePromoCode,
  fetchPromoCodes,
  type PromoCode,
  type PromoCodeInput,
  type PromoCodeType,
} from '../api/promoCodes.api';
import { getErrorMessage } from '../api/errorMessage';

const initialForm: PromoCodeInput = {
  code: '',
  type: 'percent',
  discountValue: 10,
  minOrderAmount: 0,
  expiresAt: '',
};

function formatCurrency(value: number): string {
  return `${value.toFixed(2)} DT`;
}

export default function PromoCodesPage() {
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [form, setForm] = useState<PromoCodeInput>(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    fetchPromoCodes()
      .then((codes) => {
        if (active) {
          setPromoCodes(codes);
          setError('');
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError, 'Chargement impossible.'));
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setBusyId(null);
        }
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  function refresh() {
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await createPromoCode({
        ...form,
        code: form.code.trim().toUpperCase(),
        expiresAt: new Date(`${form.expiresAt}T23:59:59`).toISOString(),
      });
      setForm(initialForm);
      refresh();
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError, 'Création du code impossible.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate(promo: PromoCode) {
    if (!window.confirm(`Désactiver le code ${promo.code} ?`)) return;
    setBusyId(promo._id);
    setError('');
    try {
      await deactivatePromoCode(promo._id);
      refresh();
    } catch (deactivateError: unknown) {
      setBusyId(null);
      setError(getErrorMessage(deactivateError, 'Désactivation impossible.'));
    }
  }

  function updateType(type: PromoCodeType) {
    setForm((current) => ({
      ...current,
      type,
      discountValue:
        type === 'percent' ? Math.min(current.discountValue, 100) : current.discountValue,
    }));
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-gray-900 md:text-3xl">Codes promo</h1>
          <p className="mt-1 text-sm text-gray-500">
            Créez des remises et désactivez les codes qui ne doivent plus être utilisés.
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 font-semibold text-gray-700 disabled:opacity-50 sm:w-auto"
        >
          <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
          Actualiser
        </button>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="grid gap-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:grid-cols-2 md:p-6 xl:grid-cols-6"
      >
        <label className="space-y-1 text-sm font-semibold text-gray-700">
          Code
          <input
            required
            minLength={2}
            maxLength={40}
            pattern="[A-Za-z0-9_-]+"
            value={form.code}
            onChange={(event) =>
              setForm((current) => ({ ...current, code: event.target.value.toUpperCase() }))
            }
            className="w-full rounded-lg border border-gray-200 px-3 py-2 uppercase"
            placeholder="BIENVENUE"
          />
        </label>
        <label className="space-y-1 text-sm font-semibold text-gray-700">
          Type
          <select
            value={form.type}
            onChange={(event) =>
              updateType(event.target.value === 'fixed' ? 'fixed' : 'percent')
            }
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
          >
            <option value="percent">Pourcentage</option>
            <option value="fixed">Montant fixe (DT)</option>
          </select>
        </label>
        <label className="space-y-1 text-sm font-semibold text-gray-700">
          Remise
          <input
            required
            type="number"
            min="0.01"
            max={form.type === 'percent' ? 100 : undefined}
            step="0.01"
            value={form.discountValue}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                discountValue: Number(event.target.value),
              }))
            }
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm font-semibold text-gray-700">
          Minimum panier (DT)
          <input
            required
            type="number"
            min="0"
            step="0.01"
            value={form.minOrderAmount}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                minOrderAmount: Number(event.target.value),
              }))
            }
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm font-semibold text-gray-700">
          Date d'expiration
          <input
            required
            type="date"
            min={new Date().toISOString().slice(0, 10)}
            value={form.expiresAt}
            onChange={(event) =>
              setForm((current) => ({ ...current, expiresAt: event.target.value }))
            }
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
          />
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-black px-4 py-2.5 font-bold text-brand-yellow disabled:opacity-50"
          >
            <Plus size={18} />
            {saving ? 'Création…' : 'Créer le code'}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
        <table className="admin-responsive-table min-w-[850px] w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Remise</th>
              <th className="px-4 py-3 text-right">Minimum panier</th>
              <th className="px-4 py-3">Expire le</th>
              <th className="px-4 py-3">Statut</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {promoCodes.map((promo) => (
              <tr key={promo._id} className="border-t border-gray-100">
                <td data-label="Code" className="px-4 py-4 font-black">{promo.code}</td>
                <td data-label="Remise" className="px-4 py-4 font-semibold">
                  {promo.type === 'percent'
                    ? `${promo.discountValue}%`
                    : formatCurrency(promo.discountValue)}
                </td>
                <td data-label="Minimum panier" className="px-4 py-4 text-right">
                  {formatCurrency(promo.minOrderAmount)}
                </td>
                <td data-label="Expire le" className="px-4 py-4">
                  {new Date(promo.expiresAt).toLocaleDateString('fr-TN')}
                </td>
                <td data-label="Statut" className="px-4 py-4">
                  <span
                    className={`rounded-lg px-2 py-1 text-xs font-bold ${
                      promo.isActive
                        ? 'bg-green-100 text-green-700'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {promo.isActive ? 'Actif' : 'Inactif'}
                  </span>
                </td>
                <td data-label="Action" className="px-4 py-4 text-right">
                  {promo.isActive && (
                    <button
                      type="button"
                      onClick={() => handleDeactivate(promo)}
                      disabled={busyId !== null || loading}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-red-50 px-3 py-2 font-semibold text-red-700 disabled:opacity-50"
                    >
                      <TicketCheck size={16} />
                      {busyId === promo._id ? 'Traitement…' : 'Désactiver'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!loading && promoCodes.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-gray-500">
                  Aucun code promo.
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-gray-500">
                  Chargement…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
