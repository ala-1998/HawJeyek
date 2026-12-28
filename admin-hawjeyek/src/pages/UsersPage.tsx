import axios from 'axios';
import { useEffect, useState, type FormEvent } from 'react';
import { fetchUsersPage, deleteUser } from '../api/admin.api';
import {
  resetUserPassword,
  updateUser as saveUser,
  type UpdateUserPayload,
} from '../api/users.api';
import type { User } from '../api/types';
import { KeyRound, Pencil, Trash2 } from 'lucide-react';
import AdminAccounts from '../components/AdminAccounts';
import Avatar from '../components/Avatar';

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [pagination, setPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    pages: number;
  } | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [role, setRole] = useState('all');
  const [refreshKey, setRefreshKey] = useState(0);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [editTarget, setEditTarget] = useState<User | null>(null);
  const [editForm, setEditForm] = useState<UpdateUserPayload>({
    name: '',
    email: '',
    phone: '',
    role: 'client',
  });
  const [savingUser, setSavingUser] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let active = true;
    fetchUsersPage({ search: appliedSearch, role, page, limit: 20 })
      .then((data) => {
        if (active) {
          setUsers(data.data);
          setPagination(data.pagination);
          setError('');
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setError(error instanceof Error ? error.message : 'Impossible de charger les utilisateurs.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [appliedSearch, page, role, refreshKey]);

  function refresh() {
    setLoading(true);
    setPage(1);
    setRefreshKey((key) => key + 1);
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Supprimer ${name} ? Cette action est irréversible.`)) return;
    try {
      await deleteUser(id);
      if (users.length === 1 && page > 1) {
        setLoading(true);
        setPage((current) => current - 1);
      } else {
        refresh();
      }
    } catch (actionError: unknown) {
      setError(actionError instanceof Error ? actionError.message : 'Impossible de supprimer cet utilisateur.');
    }
  }

  function openEditModal(user: User) {
    setEditTarget(user);
    setEditForm({
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    });
    setError('');
  }

  async function handleUpdateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editTarget) return;
    setSavingUser(true);
    try {
      await saveUser(editTarget._id, {
        ...editForm,
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.replace(/\s/g, ''),
      });
      setEditTarget(null);
      setToast({ message: 'Profil utilisateur mis à jour.', type: 'success' });
      refresh();
    } catch (actionError: unknown) {
      const responseMessage = axios.isAxiosError<{ message?: unknown }>(actionError)
        ? actionError.response?.data?.message
        : undefined;
      setToast({
        message: typeof responseMessage === 'string'
          ? responseMessage
          : actionError instanceof Error
            ? actionError.message
            : 'Impossible de modifier cet utilisateur.',
        type: 'error',
      });
    } finally {
      setSavingUser(false);
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetTarget) return;
    try {
      await resetUserPassword(resetTarget._id, newPassword);
      setToast({ message: `Mot de passe réinitialisé pour ${resetTarget.name}.`, type: 'success' });
      setError('');
      setResetTarget(null);
      setNewPassword('');
    } catch (actionError: unknown) {
      setError(actionError instanceof Error ? actionError.message : 'Impossible de réinitialiser le mot de passe.');
    }
  }

  const roleColors: Record<string, string> = {
    client: 'bg-blue-100 text-blue-700',
    courier: 'bg-yellow-100 text-yellow-700',
    merchant: 'bg-purple-100 text-purple-700',
    admin: 'bg-red-100 text-red-700',
  };

  return (
    <div>
      <AdminAccounts onCreated={refresh} />

      <div className="mb-6 flex flex-col items-start justify-between gap-3 sm:mb-8 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black md:text-3xl">Utilisateurs</h1>
          <p className="mt-1 text-gray-500">
            {pagination
              ? `${pagination.total === 0 ? 0 : (page - 1) * pagination.limit + 1}-${Math.min(page * pagination.limit, pagination.total)} sur ${pagination.total} résultats`
              : 'Chargement des utilisateurs...'}
          </p>
        </div>
      </div>

      {error && (
        <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">
          {error}
        </p>
      )}
      {toast && (
        <p
          className={`fixed right-5 top-5 z-[100] max-w-md rounded-xl p-4 text-sm font-semibold shadow-lg ${
            toast.type === 'success'
              ? 'bg-green-50 text-green-700'
              : 'bg-red-50 text-red-700'
          }`}
          role={toast.type === 'error' ? 'alert' : 'status'}
        >
          {toast.message}
        </p>
      )}

      {/* Filtres */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          placeholder="Rechercher..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              setLoading(true);
              setPage(1);
              setAppliedSearch(search);
              setRefreshKey((key) => key + 1);
            }
          }}
          className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-white px-4 py-3 text-base outline-none focus:border-brand-yellow"
        />
        <select
          value={role}
          onChange={(e) => {
            setLoading(true);
            setPage(1);
            setRole(e.target.value);
          }}
          className="min-h-11 w-full rounded-xl border border-gray-200 bg-white px-4 py-3 font-semibold outline-none focus:border-brand-yellow sm:w-auto"
        >
          <option value="all">Tous</option>
          <option value="client">Clients</option>
          <option value="courier">Livreurs</option>
          <option value="merchant">Commerçants</option>
          <option value="admin">Admins</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-gray-500">Chargement...</div>
        ) : (
          <table className="admin-responsive-table w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-6 py-3 text-sm font-black text-gray-600">
                  Nom
                </th>
                <th className="text-left px-6 py-3 text-sm font-black text-gray-600">
                  Email
                </th>
                <th className="text-left px-6 py-3 text-sm font-black text-gray-600">
                  Téléphone
                </th>
                <th className="text-left px-6 py-3 text-sm font-black text-gray-600">
                  Rôle
                </th>
                <th className="text-left px-6 py-3 text-sm font-black text-gray-600">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user._id} className="border-b hover:bg-gray-50">
                  <td data-label="Nom" className="px-6 py-4 font-bold">
                    <span className="flex items-center gap-3">
                      <Avatar src={user.avatar} name={user.name} size="md" />
                      {user.name}
                    </span>
                  </td>
                  <td data-label="Email" className="break-all px-6 py-4 text-gray-600">{user.email}</td>
                  <td data-label="Téléphone" className="px-6 py-4 text-gray-600">{user.phone}</td>
                  <td data-label="Rôle" className="px-6 py-4">
                    <span className={`rounded-lg px-3 py-1 text-xs font-bold ${roleColors[user.role]}`}>
                      {user.role === 'client' ? 'Client' :
                        user.role === 'merchant' ? 'Commerçant' :
                          user.role === 'courier' ? 'Livreur' : 'Admin'}
                    </span>
                  </td>
                  <td data-label="Actions" className="px-6 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => openEditModal(user)}
                      className="mr-2 inline-flex min-h-10 items-center gap-1 rounded-lg px-2 py-2 text-sm font-bold text-brand-dark hover:bg-brand-yellow/20"
                    >
                      <Pencil size={16} />
                      Modifier
                    </button>
                    {user.role !== 'admin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget(user);
                          setNewPassword('');
                          setError('');
                        }}
                        className="mr-2 inline-flex min-h-10 items-center gap-1 rounded-lg px-2 py-2 text-sm font-bold text-brand-dark hover:bg-brand-yellow/20"
                      >
                        <KeyRound size={16} />
                        Réinitialiser le mot de passe
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Supprimer ${user.name}`}
                      onClick={() => handleDelete(user._id, user.name)}
                      className="min-h-10 min-w-10 rounded-lg p-2 text-red-500 transition-colors hover:bg-red-50"
                    >
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pagination && pagination.pages > 1 && (
        <nav
          className="mt-5 flex items-center justify-between gap-3"
          aria-label="Pagination des utilisateurs"
        >
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setPage((current) => Math.max(1, current - 1));
            }}
            disabled={loading || page <= 1}
            className="min-h-11 rounded-lg border border-gray-200 bg-white px-4 font-bold disabled:opacity-50"
          >
            Précédent
          </button>
          <span className="text-sm font-semibold text-gray-500">
            Page {page} sur {pagination.pages}
          </span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setPage((current) => Math.min(pagination.pages, current + 1));
            }}
            disabled={loading || page >= pagination.pages}
            className="min-h-11 rounded-lg border border-gray-200 bg-white px-4 font-bold disabled:opacity-50"
          >
            Suivant
          </button>
        </nav>
      )}

      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-user-title"
            className="h-[100dvh] w-full overflow-y-auto rounded-none bg-white p-4 shadow-xl sm:h-auto sm:max-h-[90vh] sm:max-w-md sm:rounded-2xl sm:p-6"
          >
            <h2 id="edit-user-title" className="mb-1 text-xl font-black">
              Modifier l’utilisateur
            </h2>
            <p className="mb-5 text-sm text-gray-500">{editTarget.name}</p>
            <form onSubmit={(event) => void handleUpdateUser(event)} className="space-y-4">
              <label className="block text-sm font-bold">
                Nom complet
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="name"
                  value={editForm.name}
                  onChange={(event) => setEditForm({ ...editForm, name: event.target.value })}
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 text-base font-medium outline-none focus:border-brand-yellow"
                />
              </label>
              <label className="block text-sm font-bold">
                Email
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={editForm.email}
                  onChange={(event) => setEditForm({ ...editForm, email: event.target.value })}
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 text-base font-medium outline-none focus:border-brand-yellow"
                />
              </label>
              <label className="block text-sm font-bold">
                Téléphone
                <input
                  type="tel"
                  required
                  pattern="\\+?[0-9]{8,15}"
                  title="Entrez 8 à 15 chiffres, avec un + initial facultatif."
                  autoComplete="tel"
                  value={editForm.phone}
                  onChange={(event) => setEditForm({ ...editForm, phone: event.target.value })}
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 text-base font-medium outline-none focus:border-brand-yellow"
                />
              </label>
              <label className="block text-sm font-bold">
                Rôle
                <select
                  value={editForm.role}
                  onChange={(event) =>
                    setEditForm({ ...editForm, role: event.target.value as User['role'] })
                  }
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 bg-white px-3 text-base font-medium outline-none focus:border-brand-yellow"
                >
                  <option value="client">Client</option>
                  <option value="merchant">Commerçant</option>
                  <option value="courier">Livreur</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={savingUser}
                  onClick={() => setEditTarget(null)}
                  className="min-h-11 rounded-lg border border-gray-200 px-4 font-bold disabled:opacity-60"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="min-h-11 rounded-lg bg-ink-black px-4 font-bold text-brand-yellow disabled:opacity-60"
                >
                  {savingUser ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-password-title"
            className="h-[100dvh] w-full overflow-y-auto rounded-none bg-white p-4 shadow-xl sm:h-auto sm:max-h-[90vh] sm:max-w-md sm:rounded-2xl sm:p-6"
          >
            <h2 id="reset-password-title" className="mb-4 text-xl font-black">
              Réinitialiser le mot de passe
            </h2>
            <p className="mb-4 text-sm text-gray-600">{resetTarget.name}</p>
            <form onSubmit={(event) => void handleResetPassword(event)} className="space-y-4">
              <label className="block text-sm font-bold">
                Nouveau mot de passe
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 text-base font-medium outline-none focus:border-brand-yellow"
                />
              </label>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="min-h-11 rounded-lg border border-gray-200 px-4 font-bold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-11 rounded-lg bg-ink-black px-4 font-bold text-brand-yellow"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}