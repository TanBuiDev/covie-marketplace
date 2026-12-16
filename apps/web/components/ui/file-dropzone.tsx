"use client";

import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { UploadSimple, X } from "@phosphor-icons/react";
import styles from "./file-dropzone.module.css";

export interface FileDropzoneProps {
  onFilesSelected: (files: File[]) => void;
  accept?: string;
  maxSizeMb?: number;
  maxFiles?: number;
  multiple?: boolean;
  disabled?: boolean;
  title?: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  previewUrls?: string[];
  onRemovePreview?: (index: number) => void;
  className?: string;
  id?: string;
}

export function FileDropzone({
  onFilesSelected,
  accept = "image/*",
  maxSizeMb = 5,
  maxFiles = 10,
  multiple = false,
  disabled = false,
  title,
  subtitle,
  icon,
  previewUrls = [],
  onRemovePreview,
  className,
  id,
}: FileDropzoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const validateAndEmit = (incomingFiles: FileList | File[]) => {
    setErrorMessage(null);
    const fileArray = Array.from(incomingFiles);

    if (fileArray.length === 0) return;

    if (!multiple && fileArray.length > 1) {
      setErrorMessage("Chỉ được tải lên 1 tệp duy nhất.");
      return;
    }

    if (maxFiles && fileArray.length > maxFiles) {
      setErrorMessage(`Vượt quá số lượng tệp tối đa (${maxFiles} tệp).`);
      return;
    }

    const maxSizeBytes = maxSizeMb * 1024 * 1024;
    const validFiles: File[] = [];

    for (const file of fileArray) {
      if (file.size > maxSizeBytes) {
        setErrorMessage(`Tệp "${file.name}" vượt quá dung lượng ${maxSizeMb}MB.`);
        return;
      }
      validFiles.push(file);
    }

    onFilesSelected(validFiles);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (disabled) return;
    setIsDragOver(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (disabled) return;
    setIsDragOver(false);

    if (e.dataTransfer?.files) {
      validateAndEmit(e.dataTransfer.files);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      validateAndEmit(e.target.files);
    }
    // reset value so same file can be chosen again if removed
    e.target.value = "";
  };

  const handleClick = () => {
    if (!disabled) {
      inputRef.current?.click();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      inputRef.current?.click();
    }
  };

  return (
    <div id={id} className={`${styles.container} ${className || ""}`}>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`${styles.dropzone} ${isDragOver ? styles.dragOver : ""} ${
          disabled ? styles.disabled : ""
        }`}
        data-testid="file-dropzone"
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={handleInputChange}
          className={styles.hiddenInput}
          data-testid="file-dropzone-input"
        />

        <div className={styles.iconWrapper} aria-hidden="true">
          {icon || <UploadSimple size={24} weight="bold" />}
        </div>

        <p className={styles.title}>
          {title || (
            <>
              Kéo thả tệp vào đây hoặc <span className={styles.highlight}>chọn từ thiết bị</span>
            </>
          )}
        </p>

        <p className={styles.subtitle}>
          {subtitle || `Hỗ trợ ${accept.replace("/*", "")} tối đa ${maxSizeMb}MB`}
        </p>

        {errorMessage && (
          <p className={styles.errorMessage} role="alert">
            {errorMessage}
          </p>
        )}
      </div>

      {previewUrls.length > 0 && (
        <div className={styles.previewGrid} data-testid="dropzone-previews">
          {previewUrls.map((url, idx) => (
            <div key={idx} className={styles.previewItem}>
              <img src={url} alt={`Preview ${idx + 1}`} className={styles.previewImg} />
              {onRemovePreview && (
                <button
                  type="button"
                  onClick={() => onRemovePreview(idx)}
                  className={styles.removeBtn}
                  aria-label={`Xóa ảnh ${idx + 1}`}
                >
                  <X size={12} weight="bold" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
