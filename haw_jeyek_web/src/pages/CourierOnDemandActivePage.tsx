import axios from 'axios';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  fetchActiveCourierOnDemandDelivery,
  updateCourierOnDemandStatus,
  type CourierOnDemandAssignment,
} from '../api/courier.api';
import {
  connectSocket,
  disconnectSocket,
  type OnDemandDeliveryEvent,
  type OrderSocket,
} from '../api/socket';
import ChatLauncher from '../components/ChatLauncher';
import { useAuthStore } from '../store/auth.store';
import { useToastStore } from '../store/toast.store';

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible de charger la course active.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function getStatusLabel(status: string): string {
  switch (status) {
    case 'accepted':
      return 'Demande acceptée — à récupérer';
    case 'picked_up':
      return 'Colis récupéré';
    case 'in_transit':
      return 'En route vers le client';
    default:
      return status;
  }
}

function getAction(status: string): {
  nextStatus: 'picked_up' | 'in_transit' | 'delivered';
  label: string;
} | null {
  switch (status) {
    case 'accepted':
      return { nextStatus: 'picked_up', label: 'Colis récupéré' };
    case 'picked_up':
      return { nextStatus: 'in_transit', label: 'Démarrer la livraison' };
    case 'in_transit':
      return { nextStatus: 'delivered', label: 'Confirmer la livraison' };
    default:
      return null;
  }
}

function getDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export default function CourierOnDemandActivePage() {
  const navigate = useNavigate();
  const token = useAuthStore((state) => state.token);
  const showToast = useToastStore((state) => state.show);
  const [delivery, setDelivery] =
    useState<CourierOnDemandAssignment | null>(null);
  const [confirmationCode, setConfirmationCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const deliveryIdRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchActiveCourierOnDemandDelivery()
      .then((activeDelivery) => {
        if (!active) return;
        setDelivery(activeDelivery);
        deliveryIdRef.current = activeDelivery?._id ?? null;
        setError('');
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
  }, [refreshKey]);

  useEffect(() => {
    if (!token) return;
    const socket: OrderSocket = connectSocket(token);
    const handleDeliveryStatus = (event: OnDemandDeliveryEvent) => {
      if (event.deliveryId !== deliveryIdRef.current || !event.status) return;
      setDelivery((current) =>
        current ? { ...current, status: event.status! } : current,
      );
    };
    socket.on('onDemand:statusChanged', handleDeliveryStatus);
    if (!socket.connected) socket.connect();

    return () => {
      socket.off('onDemand:statusChanged', handleDeliveryStatus);
      disconnectSocket();
    };
  }, [token]);

  async function advanceDelivery() {
    if (!delivery || busy) return;
    const action = getAction(delivery.status);
    if (!action) return;
    if (action.nextStatus === 'delivered' && !confirmationCode.trim()) {
      setError('Saisissez le code de confirmation fourni par le client.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      await updateCourierOnDemandStatus(
        delivery._id,
        action.nextStatus,
        action.nextStatus === 'delivered' ? confirmationCode.trim() : undefined,
      );
      if (action.nextStatus === 'delivered') {
        showToast('Livraison terminée !');
        navigate('/courier', { replace: true });
        return;
      }

      setDelivery((current) =>
        current ? { ...current, status: action.nextStatus } : current,
      );
      setConfirmationCode('');
      showToast('Étape de livraison mise à jour.');
    } catch (statusError: unknown) {
      const message = getErrorMessage(statusError);
      setError(message);
      showToast(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const action = delivery ? getAction(delivery.status) : null;

  return (
    <main className="min-h-screen bg-bg px-5 pb-8 pt-4 text-ink-black">
      <div className="mx-auto max-w-2xl">
        <header className="flex items-center gap-3">
          <Link
            to="/courier"
            aria-label="Retour au tableau de bord"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-lg font-black shadow-sm"
          >
            ←
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black">Course On-Demand</h1>
            {delivery && (
              <p className="truncate text-xs font-semibold text-text-secondary">
                Réf. {delivery.reference}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setRefreshKey((key) => key + 1);
            }}
            disabled={loading}
            aria-label="Actualiser la course"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white shadow-sm disabled:opacity-50"
          >
            <span className={loading ? 'animate-spin' : ''} aria-hidden="true">
              ↻
            </span>
          </button>
        </header>

        {delivery &&
          delivery.status !== 'delivered' &&
          delivery.status !== 'cancelled' && (
            <div className="mt-4">
              <ChatLauncher
                conversationType="on_demand"
                conversationId={delivery._id}
                otherName={delivery.customerId.name}
                otherAvatar={delivery.customerId.avatar}
              />
            </div>
          )}

        {loading && !delivery ? (
          <div className="grid min-h-[65vh] place-items-center">
            <span
              className="h-9 w-9 animate-spin rounded-full border-[3px] border-brand-yellow border-t-brand-dark"
              role="status"
              aria-label="Chargement de la course"
            />
          </div>
        ) : error && !delivery ? (
          <section className="mt-6 rounded-[18px] border border-danger/20 bg-danger/10 p-4">
            <p className="text-sm font-semibold text-danger" role="alert">
              {error}
            </p>
            <button
              type="button"
              onClick={() => setRefreshKey((key) => key + 1)}
              className="mt-3 rounded-xl bg-ink-black px-4 py-2.5 text-sm font-bold text-white"
            >
              Réessayer
            </button>
          </section>
        ) : !delivery ? (
          <section className="mt-8 rounded-[22px] bg-white px-6 py-10 text-center">
            <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-brand-yellow/15 text-3xl">
              🚴
            </span>
            <h2 className="mt-4 text-lg font-black">Aucune course active</h2>
            <p className="mt-2 text-sm leading-6 text-text-secondary">
              Retournez aux demandes disponibles pour proposer un prix.
            </p>
            <Link
              to="/courier/requests"
              className="mt-5 inline-flex min-h-12 items-center justify-center rounded-xl bg-ink-black px-5 py-3 text-sm font-black text-brand-yellow"
            >
              Demandes disponibles
            </Link>
          </section>
        ) : (
          <div className="mt-5 space-y-4">
            <section className="rounded-[22px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark p-5 shadow-[0_6px_20px_rgba(255,193,7,0.3)]">
              <p className="text-xs font-extrabold text-black/60">
                STATUT DE LA COURSE
              </p>
              <h2 className="mt-1 text-lg font-black">
                {getStatusLabel(delivery.status)}
              </h2>
              <p className="mt-2 text-sm font-semibold">
                {delivery.description}
              </p>
            </section>

            {error && (
              <p
                role="alert"
                className="rounded-[14px] border border-danger/20 bg-danger/10 p-3 text-sm font-semibold text-danger"
              >
                {error}
              </p>
            )}

            <section className="space-y-4 rounded-[20px] bg-white p-5 shadow-[0_3px_12px_rgba(0,0,0,0.04)]">
              <h2 className="text-[15px] font-black">Détails de la course</h2>
              <div>
                <p className="text-[10px] font-extrabold text-text-tertiary">
                  À récupérer
                </p>
                <p className="mt-1 text-sm font-black">
                  {delivery.pickupAddress.address}
                </p>
                <a
                  href={getDirectionsUrl(
                    delivery.pickupAddress.lat,
                    delivery.pickupAddress.lng,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex min-h-9 items-center rounded-lg border border-surface px-3 text-xs font-extrabold text-brand-dark"
                >
                  Itinéraire vers le retrait
                </a>
              </div>
              <div className="border-t border-surface pt-4">
                <p className="text-[10px] font-extrabold text-text-tertiary">
                  À livrer à {delivery.customerId.name}
                </p>
                <p className="mt-1 text-sm font-black">
                  {delivery.dropoffAddress.address}
                </p>
                {delivery.customerId.phone && (
                  <a
                    href={`tel:${delivery.customerId.phone}`}
                    className="mt-2 inline-flex min-h-9 items-center rounded-lg border border-surface px-3 text-xs font-extrabold text-brand-dark"
                  >
                    Appeler le client
                  </a>
                )}
                <a
                  href={getDirectionsUrl(
                    delivery.dropoffAddress.lat,
                    delivery.dropoffAddress.lng,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-2 inline-flex min-h-9 items-center rounded-lg border border-surface px-3 text-xs font-extrabold text-text-secondary"
                >
                  Itinéraire vers le client
                </a>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-surface pt-4 text-xs font-bold">
                {delivery.deliveryPrice !== undefined && (
                  <span className="rounded-full bg-brand-yellow/20 px-3 py-2 text-brand-dark">
                    Tarif zone · {delivery.deliveryPrice.toFixed(2)} DT
                  </span>
                )}
                {delivery.finalPrice !== undefined && (
                  <span className="rounded-full bg-brand-yellow/20 px-3 py-2 text-brand-dark">
                    Prix accepté · {delivery.finalPrice.toFixed(2)} DT
                  </span>
                )}
                {delivery.distanceKm !== undefined && (
                  <span className="rounded-full bg-surface px-3 py-2">
                    {delivery.distanceKm.toFixed(1)} km
                  </span>
                )}
                {delivery.etaMinutes !== undefined && (
                  <span className="rounded-full bg-surface px-3 py-2">
                    ~{delivery.etaMinutes} min
                  </span>
                )}
              </div>
            </section>

            {action?.nextStatus === 'delivered' && (
              <label className="block rounded-[18px] bg-white p-4">
                <span className="text-sm font-black">
                  Code de confirmation du client
                </span>
                <input
                  value={confirmationCode}
                  onChange={(event) => setConfirmationCode(event.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={4}
                  className="mt-2 min-h-12 w-full rounded-xl border border-surface px-4 text-sm font-bold"
                  placeholder="4 chiffres"
                />
              </label>
            )}

            {action ? (
              <button
                type="button"
                onClick={() => void advanceDelivery()}
                disabled={busy}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark px-5 py-3 text-[15px] font-black text-ink-black shadow-[0_6px_20px_rgba(255,193,7,0.3)] disabled:cursor-wait disabled:opacity-60"
              >
                {busy ? 'Mise à jour...' : action.label}
              </button>
            ) : (
              <p className="rounded-[14px] bg-white p-4 text-center text-sm font-bold text-text-secondary">
                Cette course ne peut pas avancer depuis son statut actuel.
              </p>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
