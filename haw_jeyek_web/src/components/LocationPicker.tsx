// RTL-ready: logical properties migrated
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import L, { type LatLngExpression, type Marker as LeafletMarker } from 'leaflet';
import {
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { KELIBIA_CENTER, KELIBIA_LABEL } from '../utils/location';
import 'leaflet/dist/leaflet.css';

export interface LocationSelection {
  address: string;
  lat: number;
  lng: number;
}

interface LocationPickerProps {
  onClose: () => void;
  onConfirm: (location: LocationSelection) => void;
  initialValue?: LocationSelection | null;
  title?: string;
}

interface NominatimSearchResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

interface NominatimReverseResult {
  display_name?: string;
  error?: string;
}

const MAX_ADDRESS_LENGTH = 500;
const REQUEST_INTERVAL_MS = 1100;
const NOMINATIM_BASE_URL = (
  import.meta.env.VITE_NOMINATIM_BASE_URL?.trim() ||
  'https://nominatim.openstreetmap.org'
).replace(/\/+$/, '');

let nominatimQueue: Promise<void> = Promise.resolve();
let lastNominatimRequestAt = 0;
const nominatimCache = new Map<string, unknown>();

Reflect.deleteProperty(L.Icon.Default.prototype, '_getIconUrl');
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

async function requestNominatim<T>(url: string): Promise<T> {
  const cached = nominatimCache.get(url);
  if (cached !== undefined) return cached as T;

  const request = nominatimQueue.then(async () => {
    const wait = Math.max(
      0,
      REQUEST_INTERVAL_MS - (Date.now() - lastNominatimRequestAt),
    );
    if (wait > 0) {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, wait);
      });
    }

    lastNominatimRequestAt = Date.now();
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error('Le service de recherche d’adresse est indisponible.');
    }

    const result = (await response.json()) as T;
    if (nominatimCache.size >= 100) {
      const oldestKey = nominatimCache.keys().next().value;
      if (oldestKey !== undefined) nominatimCache.delete(oldestKey);
    }
    nominatimCache.set(url, result);
    return result;
  });

  nominatimQueue = request.then(
    () => undefined,
    () => undefined,
  );
  return request;
}

function MapCamera({ center }: { center: LatLngExpression }) {
  const map = useMap();

  useEffect(() => {
    map.setView(center, Math.max(map.getZoom(), 15), { animate: true });
  }, [center, map]);

  return null;
}

function MapClickHandler({
  onChoose,
}: {
  onChoose: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(event) {
      onChoose(event.latlng.lat, event.latlng.lng);
    },
  });

  return null;
}

function geolocationErrorMessage(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED) {
    return 'Vous avez refusé l’accès à votre position. Vous pouvez toujours choisir un point sur la carte.';
  }
  if (error.code === error.TIMEOUT) {
    return 'La recherche de votre position a expiré. Réessayez ou choisissez sur la carte.';
  }
  return 'Votre position est momentanément indisponible. Vous pouvez choisir sur la carte.';
}

export default function LocationPicker({
  onClose,
  onConfirm,
  initialValue,
  title = 'Choisir une adresse',
}: LocationPickerProps) {
  const [point, setPoint] = useState(() =>
    initialValue
      ? { lat: initialValue.lat, lng: initialValue.lng }
      : KELIBIA_CENTER,
  );
  const [address, setAddress] = useState(initialValue?.address ?? '');
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState<NominatimSearchResult[]>(
    [],
  );
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [reverseGeocoding, setReverseGeocoding] = useState(false);
  const [error, setError] = useState('');
  const searchRequestId = useRef(0);
  const reverseRequestId = useRef(0);
  const mapCenter = useMemo(
    () => [point.lat, point.lng] as LatLngExpression,
    [point.lat, point.lng],
  );

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  async function searchAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchText.trim();
    if (query.length < 3) {
      setError('Saisissez au moins trois caractères pour rechercher une adresse.');
      setSearchResults([]);
      return;
    }

    const requestId = ++searchRequestId.current;
    setSearching(true);
    setError('');
    setSearchResults([]);
    const params = new URLSearchParams({
      q: query,
      format: 'jsonv2',
      addressdetails: '1',
      limit: '5',
      'accept-language': 'fr',
    });

    try {
      const results = await requestNominatim<NominatimSearchResult[]>(
        `${NOMINATIM_BASE_URL}/search?${params.toString()}`,
      );
      if (requestId !== searchRequestId.current) return;
      setSearchResults(results);
      if (results.length === 0) setError('Aucune adresse trouvée.');
    } catch (searchError: unknown) {
      if (requestId === searchRequestId.current) {
        setError(
          searchError instanceof Error
            ? searchError.message
            : 'Impossible de rechercher cette adresse.',
        );
      }
    } finally {
      if (requestId === searchRequestId.current) setSearching(false);
    }
  }

  async function reverseGeocode(lat: number, lng: number) {
    const requestId = ++reverseRequestId.current;
    setPoint({ lat, lng });
    setAddress('');
    setError('');
    setReverseGeocoding(true);

    const params = new URLSearchParams({
      lat: lat.toString(),
      lon: lng.toString(),
      format: 'jsonv2',
      addressdetails: '1',
      zoom: '18',
      'accept-language': 'fr',
    });

    try {
      const result = await requestNominatim<NominatimReverseResult>(
        `${NOMINATIM_BASE_URL}/reverse?${params.toString()}`,
      );
      if (requestId !== reverseRequestId.current) return;
      if (result.display_name) {
        setAddress(result.display_name);
        setSearchText(result.display_name);
      } else {
        setError(
          'Aucune adresse n’a été trouvée à cet endroit. Vous pouvez saisir l’adresse manuellement.',
        );
      }
    } catch (reverseError: unknown) {
      if (requestId === reverseRequestId.current) {
        setError(
          reverseError instanceof Error
            ? reverseError.message
            : 'Impossible de déterminer l’adresse de ce point.',
        );
      }
    } finally {
      if (requestId === reverseRequestId.current) {
        setReverseGeocoding(false);
      }
    }
  }

  function locateUser() {
    setError('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError(
        'Ce navigateur ne prend pas en charge la géolocalisation. Choisissez un point directement sur la carte.',
      );
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        void reverseGeocode(coords.latitude, coords.longitude);
      },
      (locationError) => {
        setLocating(false);
        setError(geolocationErrorMessage(locationError));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  }

  function chooseSearchResult(result: NominatimSearchResult) {
    const lat = Number(result.lat);
    const lng = Number(result.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setError('Les coordonnées de cette adresse sont invalides.');
      return;
    }
    setPoint({ lat, lng });
    setAddress(result.display_name);
    setSearchText(result.display_name);
    setSearchResults([]);
    setError('');
  }

  function confirmLocation() {
    if (address.trim().length < 5 || address.trim().length > MAX_ADDRESS_LENGTH) {
      setError('Sélectionnez une adresse ou saisissez-en une valide.');
      return;
    }
    onConfirm({ address: address.trim(), lat: point.lat, lng: point.lng });
  }

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-picker-title"
        className="flex max-h-[96dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[24px] bg-white text-ink-black shadow-2xl sm:max-h-[92vh] sm:rounded-[24px]"
      >
        <header className="flex items-center justify-between gap-3 border-b border-surface px-4 py-3 sm:px-5">
          <div>
            <h2
              id="location-picker-title"
              className="text-base font-black sm:text-lg"
            >
              {title}
            </h2>
            <p className="mt-0.5 text-xs font-medium text-text-secondary">
              Recherchez une adresse ou déplacez le repère sur la carte.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface text-lg font-bold"
          >
            ×
          </button>
        </header>

        <div className="space-y-3 overflow-y-auto p-4 sm:p-5">
          <form onSubmit={(event) => void searchAddress(event)}>
            <label
              htmlFor="location-search"
              className="mb-1.5 block text-xs font-extrabold"
            >
              Rechercher une adresse
            </label>
            <div className="flex gap-2">
              <input
                id="location-search"
                type="search"
                maxLength={250}
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder={`Ex. Centre-ville, ${KELIBIA_LABEL}`}
                className="min-h-12 min-w-0 flex-1 rounded-xl border border-surface bg-bg px-3 text-sm outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/30"
              />
              <button
                type="submit"
                disabled={searching}
                className="min-h-12 shrink-0 rounded-xl bg-ink-black px-4 text-sm font-black text-brand-yellow disabled:opacity-60"
              >
                {searching ? 'Recherche…' : 'Rechercher'}
              </button>
            </div>
          </form>

          {searchResults.length > 0 && (
            <ul
              className="max-h-36 overflow-y-auto rounded-xl border border-surface bg-white"
              aria-label="Résultats de recherche"
            >
              {searchResults.map((result) => (
                <li key={result.place_id}>
                  <button
                    type="button"
                    onClick={() => chooseSearchResult(result)}
                    className="w-full border-b border-surface px-3 py-2.5 text-start text-xs font-semibold last:border-0 hover:bg-brand-yellow/10"
                  >
                    {result.display_name}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-text-secondary">
              Les résultats sont chargés uniquement après votre recherche.
            </p>
            <button
              type="button"
              onClick={() => void locateUser()}
              disabled={locating}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand-yellow px-3 py-2 text-xs font-black text-ink-black disabled:opacity-60"
            >
              <span aria-hidden="true">⌖</span>
              {locating ? 'Localisation…' : 'Ma position actuelle'}
            </button>
          </div>

          <div className="h-[34vh] min-h-[230px] overflow-hidden rounded-[16px] border border-surface sm:h-[42vh] sm:min-h-[300px]">
            <MapContainer
              center={mapCenter}
              zoom={15}
              scrollWheelZoom
              className="h-full w-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapCamera center={mapCenter} />
              <MapClickHandler onChoose={(lat, lng) => void reverseGeocode(lat, lng)} />
              <Marker
                position={mapCenter}
                draggable
                eventHandlers={{
                  dragend(event) {
                    const marker = event.target as LeafletMarker;
                    const { lat, lng } = marker.getLatLng();
                    void reverseGeocode(lat, lng);
                  },
                }}
              />
            </MapContainer>
          </div>

          <label
            htmlFor="selected-location-address"
            className="block text-xs font-extrabold"
          >
            Adresse sélectionnée
            <textarea
              id="selected-location-address"
              rows={2}
              maxLength={500}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder={
                reverseGeocoding ? 'Recherche de l’adresse…' : 'Adresse du point choisi'
              }
              className="mt-1.5 w-full resize-y rounded-xl border border-surface bg-bg px-3 py-2.5 text-sm font-medium outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/30"
            />
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-danger/10 px-3 py-2 text-xs font-semibold text-danger"
            >
              {error}
            </p>
          )}
        </div>

        <footer className="flex gap-2 border-t border-surface p-4 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 flex-1 rounded-xl bg-surface px-4 text-sm font-extrabold"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={confirmLocation}
            disabled={
              reverseGeocoding ||
              address.trim().length < 5 ||
              address.trim().length > MAX_ADDRESS_LENGTH
            }
            className="min-h-12 flex-1 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange px-4 text-sm font-black text-ink-black disabled:cursor-not-allowed disabled:opacity-50"
          >
            Confirmer
          </button>
        </footer>
      </section>
    </div>
  );
}
