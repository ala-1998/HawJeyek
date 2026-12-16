import axios from 'axios';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { apiClient } from '../api/client';
import ImageWithFallback from './ImageWithFallback';

interface ImageUploaderProps {
  imageUrl?: string;
  onUploadSuccess: (url: string) => void | Promise<void>;
  buttonLabel?: string;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024;

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible d’envoyer cette image.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue pendant l’envoi.';
}

export default function ImageUploader({
  imageUrl = '',
  onUploadSuccess,
  buttonLabel = 'Choisir une image',
}: ImageUploaderProps) {
  const [file, setFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState('');
  const [previewError, setPreviewError] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const readerRef = useRef<FileReader | null>(null);

  useEffect(
    () => () => {
      readerRef.current?.abort();
    },
    [],
  );

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.currentTarget.files?.[0] ?? null;
    event.currentTarget.value = '';
    readerRef.current?.abort();
    readerRef.current = null;
    setFile(null);
    setLocalPreview('');
    setPreviewError(false);
    setError('');
    setSuccess('');

    if (!selectedFile) return;
    if (!selectedFile.type.startsWith('image/')) {
      setError('Choisissez un fichier image.');
      return;
    }
    if (selectedFile.size > MAX_FILE_SIZE) {
      setError('La taille de l’image ne doit pas dépasser 5 Mo.');
      return;
    }

    setFile(selectedFile);
    const reader = new FileReader();
    readerRef.current = reader;
    reader.onload = () => {
      if (readerRef.current !== reader) return;
      if (typeof reader.result !== 'string') {
        setError('Impossible de prévisualiser cette image.');
        setFile(null);
        return;
      }
      setLocalPreview(reader.result);
    };
    reader.onerror = () => {
      if (readerRef.current !== reader) return;
      setError('Impossible de lire ce fichier image.');
      setFile(null);
    };
    reader.readAsDataURL(selectedFile);
  }

  async function uploadImage() {
    if (!file || uploading) return;
    setUploading(true);
    setError('');
    setSuccess('');

    const formData = new FormData();
    formData.append('image', file);

    try {
      const { data } = await apiClient.post<{ url?: string }>(
        '/upload',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      if (typeof data.url !== 'string' || !data.url.startsWith('http')) {
        throw new Error('Le serveur n’a pas renvoyé une URL d’image valide.');
      }

      readerRef.current?.abort();
      readerRef.current = null;
      await onUploadSuccess(data.url);
      setFile(null);
      setLocalPreview('');
      setPreviewError(false);
      setSuccess('Image uploadée avec succès.');
    } catch (uploadError: unknown) {
      setError(getErrorMessage(uploadError));
    } finally {
      setUploading(false);
    }
  }

  return (
    <section className="space-y-3" aria-label="Téléverser une image">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className="min-h-11 rounded-[14px] bg-ink-black px-4 py-2.5 text-sm font-extrabold text-white disabled:cursor-wait disabled:opacity-60"
      >
        {buttonLabel}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        disabled={uploading}
        className="hidden"
      />

      {localPreview && !previewError ? (
        <img
          src={localPreview}
          alt="Aperçu de l’image sélectionnée"
          className="h-24 w-24 rounded-[14px] object-cover"
          onError={() => {
            setPreviewError(true);
            setError('Impossible de prévisualiser l’image choisie.');
          }}
        />
      ) : imageUrl ? (
        <ImageWithFallback
          src={imageUrl}
          alt=""
          className="h-24 w-24 rounded-[14px] object-cover"
          loading="eager"
        />
      ) : null}

      {file && (
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-xs font-semibold text-text-secondary">
            {file.name}
          </p>
          <button
            type="button"
            onClick={() => void uploadImage()}
            disabled={uploading}
            className="min-h-10 shrink-0 rounded-xl bg-ink-black px-4 py-2 text-xs font-extrabold text-white disabled:cursor-wait disabled:opacity-60"
          >
            {uploading ? 'Envoi...' : 'Uploader'}
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-semibold text-danger">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="text-xs font-semibold text-success">
          {success}
        </p>
      )}
    </section>
  );
}
