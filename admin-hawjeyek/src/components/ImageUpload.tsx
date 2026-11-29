import { useRef, useState } from 'react';
import { Upload, X, Loader2 } from 'lucide-react';
import { apiClient } from '../api/client';
import { getErrorMessage } from '../api/errorMessage';

interface Props {
  value: string;
  onChange: (url: string) => void;
  label?: string;
  height?: string;
}

export default function ImageUpload({
  value,
  onChange,
  label = 'Image',
  height = 'h-48',
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function handleFile(file: File) {
    // Validation
    if (!file.type.startsWith('image/')) {
      setError('Sélectionnez une image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image trop lourde (max 5 MB).');
      return;
    }

    setError('');
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('image', file);

      const { data } = await apiClient.post('/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      onChange(data.data.url);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Erreur d'upload"));
    } finally {
      setUploading(false);
    }
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  }

  function onDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  function remove() {
    onChange('');
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <div>
      <label className="block text-sm font-bold mb-2">{label}</label>

      {/* Preview */}
      {value ? (
        <div className={`relative ${height} rounded-2xl overflow-hidden bg-gray-100 group`}>
          <img
            src={value}
            alt="preview"
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={remove}
            className="absolute top-2 right-2 p-2 bg-black/70 hover:bg-black text-white rounded-lg backdrop-blur"
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <div
          onClick={() => inputRef.current?.click()}
          onDrop={onDrop}
          onDragOver={(e) => e.preventDefault()}
          className={`${height} rounded-2xl border-2 border-dashed border-gray-300 hover:border-brand-yellow hover:bg-yellow-50/50 cursor-pointer flex flex-col items-center justify-center gap-2 transition-colors`}
        >
          {uploading ? (
            <>
              <Loader2 size={32} className="text-brand-dark animate-spin" />
              <p className="text-sm font-semibold text-gray-600">
                Upload en cours...
              </p>
            </>
          ) : (
            <>
              <div className="w-14 h-14 rounded-full bg-yellow-100 flex items-center justify-center">
                <Upload size={24} className="text-brand-dark" />
              </div>
              <p className="text-sm font-bold text-gray-700">
                Cliquez ou glissez une image
              </p>
              <p className="text-xs text-gray-400">
                JPG, PNG, WEBP — Max 5 MB
              </p>
            </>
          )}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={onPick}
        className="hidden"
      />

      {error && (
        <p className="text-xs text-red-500 mt-2 font-semibold">{error}</p>
      )}
    </div>
  );
}