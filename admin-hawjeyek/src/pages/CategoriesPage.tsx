import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchCategories, type Category } from '../api/categories.api';
import { ArrowRight } from 'lucide-react';

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-black md:text-3xl">Catégories</h1>
        <p className="text-gray-500 mt-1">
          Gérez les produits par catégorie
        </p>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-500">Chargement...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {categories.map((cat) => (
            <Link
              key={cat.type}
              to={`/categories/${cat.type}`}
              className="bg-white rounded-3xl p-6 shadow-sm hover:shadow-xl transition-all border border-gray-100 hover:border-brand-yellow group"
            >
              <div className="flex items-start justify-between">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-yellow to-brand-dark flex items-center justify-center text-3xl shadow-lg">
                  {cat.emoji}
                </div>
                <ArrowRight
                  size={24}
                  className="text-gray-300 group-hover:text-brand-dark group-hover:translate-x-1 transition-all"
                />
              </div>

              <h2 className="text-xl font-black mt-6">{cat.name}</h2>
              <p className="text-sm text-gray-500 mt-1">
                {cat.description}
              </p>

              <div className="flex items-center gap-3 mt-4 pt-4 border-t border-gray-100">
                <div className="flex items-center gap-1.5">
                  <span className="text-lg">📦</span>
                  <span className="font-black text-brand-dark">
                    {cat.count}
                  </span>
                  <span className="text-xs text-gray-500 font-semibold">
                    article{cat.count > 1 ? 's' : ''}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}