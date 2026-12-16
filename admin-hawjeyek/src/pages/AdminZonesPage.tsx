import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createDeliveryZone,
  deleteDeliveryZone,
  fetchDeliveryZones,
  fetchPricingConfig,
  updateDeliveryZone,
  updatePricingConfig,
  type DeliveryZone,
  type PricingConfig,
} from '../api/deliveryZones.api';

interface ZoneForm {
  name: string;
  lat: string;
  lng: string;
  radiusKm: string;
  price: string;
  isActive: boolean;
}

const EMPTY_ZONE: ZoneForm = {
  name: '',
  lat: '',
  lng: '',
  radiusKm: '2',
  price: '',
  isActive: true,
};

const NUMBER_CONFIG_FIELDS = [
  ['referenceLat', 'Latitude du point de référence'],
  ['referenceLng', 'Longitude du point de référence'],
  ['kelibiaCenterRadiusKm', 'Rayon Kélibia centre (km)'],
  ['kelibiaExtendedRadiusKm', 'Rayon Kélibia élargie (km)'],
  ['kelibiaCenterPrice', 'Tarif Kélibia centre (DT)'],
  ['kelibiaExtendedPrice', 'Tarif Kélibia élargie (DT)'],
  ['maxDistanceKm', 'Distance maximale (km)'],
] as const satisfies ReadonlyArray<
  readonly [keyof PricingConfig, string]
>;

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Une erreur est survenue.';
}

function zoneToForm(zone: DeliveryZone): ZoneForm {
  return {
    name: zone.name,
    lat: String(zone.lat),
    lng: String(zone.lng),
    radiusKm: String(zone.radiusKm),
    price: String(zone.price),
    isActive: zone.isActive,
  };
}

function toZonePayload(form: ZoneForm): Omit<DeliveryZone, '_id'> | null {
  const lat = Number(form.lat);
  const lng = Number(form.lng);
  const radiusKm = Number(form.radiusKm);
  const price = Number(form.price);
  if (
    form.name.trim().length < 2 ||
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    !Number.isFinite(lng) ||
    lng < -180 ||
    lng > 180 ||
    !Number.isFinite(radiusKm) ||
    radiusKm < 0.1 ||
    !Number.isFinite(price) ||
    price < 0
  ) {
    return null;
  }
  return {
    name: form.name.trim(),
    lat,
    lng,
    radiusKm,
    price,
    isActive: form.isActive,
  };
}

export default function AdminZonesPage() {
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [config, setConfig] = useState<PricingConfig | null>(null);
  const [zoneForm, setZoneForm] = useState<ZoneForm>(EMPTY_ZONE);
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingZone, setSavingZone] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [zoneList, pricingConfig] = await Promise.all([
        fetchDeliveryZones(),
        fetchPricingConfig(),
      ]);
      setZones(zoneList);
      setConfig(pricingConfig);
    } catch (loadError: unknown) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchDeliveryZones(), fetchPricingConfig()])
      .then(([zoneList, pricingConfig]) => {
        if (!active) return;
        setZones(zoneList);
        setConfig(pricingConfig);
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function submitZone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = toZonePayload(zoneForm);
    if (!payload) {
      setError('Vérifiez le nom, les coordonnées, le rayon et le tarif.');
      setSuccess('');
      return;
    }

    setSavingZone(true);
    setError('');
    setSuccess('');
    try {
      if (editingZoneId) {
        await updateDeliveryZone(editingZoneId, payload);
        setSuccess('Zone mise à jour.');
      } else {
        await createDeliveryZone(payload);
        setSuccess('Zone créée.');
      }
      setZoneForm(EMPTY_ZONE);
      setEditingZoneId(null);
      await loadData();
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError));
    } finally {
      setSavingZone(false);
    }
  }

  async function removeZone(zone: DeliveryZone) {
    if (!window.confirm(`Supprimer la zone « ${zone.name} » ?`)) return;
    setError('');
    setSuccess('');
    try {
      await deleteDeliveryZone(zone._id);
      setZones((current) => current.filter((entry) => entry._id !== zone._id));
      if (editingZoneId === zone._id) {
        setEditingZoneId(null);
        setZoneForm(EMPTY_ZONE);
      }
      setSuccess('Zone supprimée.');
    } catch (deleteError: unknown) {
      setError(getErrorMessage(deleteError));
    }
  }

  async function saveConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!config) return;
    setSavingConfig(true);
    setError('');
    setSuccess('');
    try {
      const saved = await updatePricingConfig(config);
      setConfig(saved);
      setSuccess('Configuration tarifaire enregistrée.');
      await loadData();
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError));
    } finally {
      setSavingConfig(false);
    }
  }

  function updateConfigNumber(field: keyof PricingConfig, value: string) {
    if (!config) return;
    const number = Number(value);
    if (!Number.isFinite(number)) return;
    setConfig({ ...config, [field]: number });
  }

  return (
    <div className="min-w-0 space-y-6 md:space-y-8">
      <header>
        <h1 className="text-2xl font-black md:text-3xl">Zones et tarification</h1>
        <p className="mt-1 text-gray-500">
          Configurez les localités fixes et les règles On-Demand de Kélibia.
        </p>
      </header>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="rounded-xl bg-green-50 p-4 text-sm font-semibold text-green-700">
          {success}
        </p>
      )}

      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-xl font-black">Configuration globale</h2>
        {config ? (
          <form onSubmit={(event) => void saveConfig(event)} className="mt-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {NUMBER_CONFIG_FIELDS.map(([field, label]) => (
                <label key={field} className="text-sm font-bold text-gray-700">
                  {label}
                  <input
                    type="number"
                    step="any"
                    required
                    value={config[field]}
                    onChange={(event) =>
                      updateConfigNumber(field, event.target.value)
                    }
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 text-sm font-semibold text-gray-900 outline-none focus:border-yellow-400"
                  />
                </label>
              ))}
              <label className="text-sm font-bold text-gray-700">
                Téléphone hors zone
                <input
                  type="tel"
                  required
                  value={config.alertPhone}
                  onChange={(event) =>
                    setConfig({ ...config, alertPhone: event.target.value })
                  }
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 text-sm font-semibold text-gray-900 outline-none focus:border-yellow-400"
                />
              </label>
              <label className="text-sm font-bold text-gray-700">
                Devise
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={config.currency}
                  onChange={(event) =>
                    setConfig({ ...config, currency: event.target.value })
                  }
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 text-sm font-semibold text-gray-900 outline-none focus:border-yellow-400"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={savingConfig}
              className="mt-5 min-h-11 rounded-xl bg-ink-black px-5 py-2.5 text-sm font-black text-brand-yellow disabled:opacity-50"
            >
              {savingConfig ? 'Enregistrement…' : 'Enregistrer la configuration'}
            </button>
          </form>
        ) : (
          <p className="mt-4 text-sm text-gray-500">
            {loading ? 'Chargement…' : 'Configuration indisponible.'}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-xl font-black">
          {editingZoneId ? 'Modifier une zone' : 'Ajouter une zone'}
        </h2>
        <form
          onSubmit={(event) => void submitZone(event)}
          className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <label className="text-sm font-bold text-gray-700">
            Nom de la localité
            <input
              required
              minLength={2}
              maxLength={100}
              value={zoneForm.name}
              onChange={(event) =>
                setZoneForm({ ...zoneForm, name: event.target.value })
              }
              className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-yellow-400"
            />
          </label>
          <label className="text-sm font-bold text-gray-700">
            Latitude
            <input
              required
              type="number"
              min="-90"
              max="90"
              step="any"
              value={zoneForm.lat}
              onChange={(event) =>
                setZoneForm({ ...zoneForm, lat: event.target.value })
              }
              className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-yellow-400"
            />
          </label>
          <label className="text-sm font-bold text-gray-700">
            Longitude
            <input
              required
              type="number"
              min="-180"
              max="180"
              step="any"
              value={zoneForm.lng}
              onChange={(event) =>
                setZoneForm({ ...zoneForm, lng: event.target.value })
              }
              className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-yellow-400"
            />
          </label>
          <label className="text-sm font-bold text-gray-700">
            Rayon (km)
            <input
              required
              type="number"
              min="0.1"
              max="100"
              step="any"
              value={zoneForm.radiusKm}
              onChange={(event) =>
                setZoneForm({ ...zoneForm, radiusKm: event.target.value })
              }
              className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-yellow-400"
            />
          </label>
          <label className="text-sm font-bold text-gray-700">
            Tarif (DT)
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={zoneForm.price}
              onChange={(event) =>
                setZoneForm({ ...zoneForm, price: event.target.value })
              }
              className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-yellow-400"
            />
          </label>
          <label className="flex items-center gap-2 self-end pb-3 text-sm font-bold text-gray-700">
            <input
              type="checkbox"
              checked={zoneForm.isActive}
              onChange={(event) =>
                setZoneForm({ ...zoneForm, isActive: event.target.checked })
              }
              className="h-4 w-4 accent-yellow-500"
            />
            Zone active
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3">
            <button
              type="submit"
              disabled={savingZone}
              className="min-h-11 rounded-xl bg-ink-black px-5 py-2.5 text-sm font-black text-brand-yellow disabled:opacity-50"
            >
              {savingZone
                ? 'Enregistrement…'
                : editingZoneId
                  ? 'Enregistrer la zone'
                  : 'Créer la zone'}
            </button>
            {editingZoneId && (
              <button
                type="button"
                onClick={() => {
                  setEditingZoneId(null);
                  setZoneForm(EMPTY_ZONE);
                }}
                className="min-h-11 rounded-xl bg-gray-100 px-5 py-2.5 text-sm font-bold text-gray-700"
              >
                Annuler
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-black">Localités configurées</h2>
            <p className="mt-1 text-sm text-gray-500">
              {zones.length} zone{zones.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="min-h-10 rounded-lg bg-gray-100 px-3 text-sm font-bold disabled:opacity-50"
          >
            Actualiser
          </button>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-gray-500">Chargement des zones…</p>
        ) : zones.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">
            Aucune zone configurée.
          </p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="admin-responsive-table w-full min-w-[720px] text-left text-sm">
              <thead className="border-b text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-3">Localité</th>
                  <th className="px-3 py-3">Coordonnées</th>
                  <th className="px-3 py-3">Rayon</th>
                  <th className="px-3 py-3">Tarif</th>
                  <th className="px-3 py-3">État</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {zones.map((zone) => (
                  <tr key={zone._id} className="border-b last:border-0">
                    <td data-label="Localité" className="px-3 py-3 font-bold">{zone.name}</td>
                    <td data-label="Coordonnées" className="px-3 py-3 text-gray-600">
                      {zone.lat.toFixed(5)}, {zone.lng.toFixed(5)}
                    </td>
                    <td data-label="Rayon" className="px-3 py-3">{zone.radiusKm} km</td>
                    <td data-label="Tarif" className="px-3 py-3 font-black">{zone.price.toFixed(2)} DT</td>
                    <td data-label="État" className="px-3 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                          zone.isActive
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {zone.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td data-label="Actions" className="px-3 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingZoneId(zone._id);
                            setZoneForm(zoneToForm(zone));
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="min-h-10 rounded-lg bg-yellow-100 px-3 py-2 text-xs font-bold text-yellow-900"
                        >
                          Modifier
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeZone(zone)}
                          className="min-h-10 rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700"
                        >
                          Supprimer
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
