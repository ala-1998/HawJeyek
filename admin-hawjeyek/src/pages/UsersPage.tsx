import { useEffect, useState } from 'react';
import { fetchUsers, deleteUser, updateUserRole } from '../api/admin.api';
import type { User } from '../api/types';
import { Trash2 } from 'lucide-react';

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [role, setRole] = useState('all');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    fetchUsers({ search: appliedSearch, role })
      .then((data) => {
        if (active) setUsers(data);
      })
      .catch((error: unknown) => {
        if (active) console.error('Load error:', error);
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
    await deleteUser(id);
    refresh();
  }

  async function handleRoleChange(id: string, newRole: string) {
    await updateUserRole(id, newRole);
    refresh();
  }

  const roleColors: Record<string, string> = {
    client: 'bg-blue-100 text-blue-700',
    courier: 'bg-yellow-100 text-yellow-700',
    merchant: 'bg-purple-100 text-purple-700',
    admin: 'bg-red-100 text-red-700',
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-black">Utilisateurs</h1>
          <p className="text-gray-500 mt-1">{users.length} utilisateurs</p>
        </div>
      </div>

      {/* Filtres */}
      <div className="flex gap-3 mb-6">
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
          className="flex-1 px-4 py-3 rounded-xl bg-white border border-gray-200 focus:border-brand-yellow outline-none"
        />
        <select
          value={role}
          onChange={(e) => {
            setLoading(true);
            setRole(e.target.value);
          }}
          className="px-4 py-3 rounded-xl bg-white border border-gray-200 focus:border-brand-yellow outline-none font-semibold"
        >
          <option value="all">Tous</option>
          <option value="client">Clients</option>
          <option value="courier">Livreurs</option>
          <option value="merchant">Commerçants</option>
          <option value="admin">Admins</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-500">Chargement...</div>
        ) : (
          <table className="w-full">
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
                <th className="text-right px-6 py-3 text-sm font-black text-gray-600">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user._id} className="border-b hover:bg-gray-50">
                  <td className="px-6 py-4 font-bold">{user.name}</td>
                  <td className="px-6 py-4 text-gray-600">{user.email}</td>
                  <td className="px-6 py-4 text-gray-600">{user.phone}</td>
                  <td className="px-6 py-4">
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
                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => handleDelete(user._id, user.name)}
                      className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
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
    </div>
  );
}