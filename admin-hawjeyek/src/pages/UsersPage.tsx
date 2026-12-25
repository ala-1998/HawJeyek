import { useEffect, useState, type FormEvent } from 'react';
import { fetchUsers, deleteUser, updateUserRole } from '../api/admin.api';
import { resetUserPassword, updateUserSize } from '../api/users.api';
import type { User } from '../api/types';
import { KeyRound, Trash2 } from 'lucide-react';
import AdminAccounts from '../components/AdminAccounts';
import Avatar from '../components/Avatar';

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [role, setRole] = useState('all');
  const [refreshKey, setRefreshKey] = useState(0);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    fetchUsers({ search: appliedSearch, role })
      .then((data) => {
        if (active) {
          setUsers(data);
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
  }, [appliedSearch, role, refreshKey]);

  function refresh() {
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Supprimer ${name} ? Cette action est irréversible.`)) return;
    try {
      await deleteUser(id);
      refresh();
    } catch (actionError: unknown) {
      setError(actionError instanceof Error ? actionError.message : 'Impossible de supprimer cet utilisateur.');
    }
  }

  async function handleRoleChange(id: string, newRole: string) {
    try {
      await updateUserRole(id, newRole);
      refresh();
    } catch (actionError: unknown) {
      setError(actionError instanceof Error ? actionError.message : 'Impossible de modifier le rôle.');
    }
  }

  async function handleSizeChange(id: string, newSize: string) {
    if (!['S', 'M', 'L', 'XL', 'XXL'].includes(newSize)) return;
    try {
      await updateUserSize(
        id,
        newSize as 'S' | 'M' | 'L' | 'XL' | 'XXL',
      );
      setNotice('Taille utilisateur mise à jour.');
      setError('');
      refresh();
    } catch (actionError: unknown) {
      setError(actionError instanceof Error ? actionError.message : 'Impossible de modifier la taille.');
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetTarget) return;
    try {
      await resetUserPassword(resetTarget._id, newPassword);
      setNotice(`Mot de passe réinitialisé pour ${resetTarget.name}.`);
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
          <p className="text-gray-500 mt-1">{users.length} utilisateurs</p>
        </div>
      </div>

      {error && (
        <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="mb-4 rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-700" role="status">
          {notice}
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
                  Taille
                </th>
                <th className="text-right px-6 py-3 text-sm font-black text-gray-600">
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
                    <select
                      value={user.role}
                      onChange={(e) =>
                        handleRoleChange(user._id, e.target.value)
                      }
                      className={`px-3 py-1 rounded-lg font-bold text-xs cursor-pointer border-none outline-none ${
                        roleColors[user.role]
                      }`}
                    >
                      <option value="client">Client</option>
                      <option value="courier">Livreur</option>
                      <option value="merchant">Commerçant</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td data-label="Taille" className="px-6 py-4">
                    <select
                      value={user.size ?? 'M'}
                      aria-label={`Modifier la taille de ${user.name}`}
                      onChange={(event) =>
                        void handleSizeChange(user._id, event.target.value)
                      }
                      className="min-h-10 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-bold outline-none focus:border-brand-yellow"
                    >
                      {(['S', 'M', 'L', 'XL', 'XXL'] as const).map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td data-label="Actions" className="px-6 py-4 text-right">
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