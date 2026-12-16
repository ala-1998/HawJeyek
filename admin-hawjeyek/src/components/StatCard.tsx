import type { ReactNode } from 'react';

interface Props {
  icon: ReactNode;
  label: string;
  value: string | number;
  color?: 'yellow' | 'green' | 'blue' | 'purple' | 'red';
}

const colorMap = {
  yellow: 'bg-yellow-100 text-yellow-700',
  green: 'bg-green-100 text-green-700',
  blue: 'bg-blue-100 text-blue-700',
  purple: 'bg-purple-100 text-purple-700',
  red: 'bg-red-100 text-red-700',
};

export default function StatCard({ icon, label, value, color = 'yellow' }: Props) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition-shadow hover:shadow-md md:p-6">
      <div
        className={`inline-flex items-center justify-center w-12 h-12 rounded-xl ${colorMap[color]}`}
      >
        {icon}
      </div>
      <p className="text-sm text-gray-500 font-medium mt-4">{label}</p>
      <p className="mt-1 break-words text-2xl font-extrabold md:text-3xl">{value}</p>
    </div>
  );
}