'use client';

import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/context/AuthContext';
import { ShopsService } from '@/lib/shopsService';
import { Shop, OrderFileItem, OrderExtraItem, PriceCalculationResult, ShopPriceItem } from '@/lib/types';
import {
  validateFileMagicBytes,
  getPdfPageCount,
  calculatePagesFromRange,
  MAX_FILE_SIZE_BYTES,
  MAX_FILES_PER_ORDER,
} from '@/lib/fileProcessing';
import {
  Upload,
  Camera,
  FileText,
  Image as ImageIcon,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Plus,
  Minus,
  Sparkles,
  ArrowRight,
  RefreshCw,
  Copy,
  Info,
  Layers,
  ChevronDown,
  ChevronUp,
  FileQuestion,
  Lock,
  Store,
} from 'lucide-react';

const DRAFT_STORAGE_KEY = 'eazyprint_order_draft';

function UploadOrderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const shopId = searchParams.get('shopId') || '';
  const { user } = useAuth();

  const [shop, setShop] = useState<Shop | null>(null);
  const [isLoadingShop, setIsLoadingShop] = useState(true);
  const [files, setFiles] = useState<OrderFileItem[]>([]);
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({});
  const [orderNote, setOrderNote] = useState('');
  const [applyToAll, setApplyToAll] = useState(false);
  const [expandedFileId, setExpandedFileId] = useState<string | null>(null);

  // Price calculation state
  const [priceCalc, setPriceCalc] = useState<PriceCalculationResult | null>(null);
  const [isCalculatingPrice, setIsCalculatingPrice] = useState(false);
  const [priceWarning, setPriceWarning] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // 1. Load shop details
  useEffect(() => {
    async function loadShop() {
      if (!shopId) {
        router.replace('/customer');
        return;
      }
      setIsLoadingShop(true);
      try {
        const found = await ShopsService.getShopById(shopId);
        setShop(found);
      } catch (e) {
        console.error('Error fetching shop:', e);
      } finally {
        setIsLoadingShop(false);
      }
    }
    loadShop();
  }, [shopId, router]);

  // 2. Restore draft if available
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedDraft = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (savedDraft) {
        const draft = JSON.parse(savedDraft);
        if (draft.shopId === shopId) {
          if (Array.isArray(draft.files) && draft.files.length > 0) {
            setFiles(draft.files);
            setExpandedFileId(draft.files[0]?.id || null);
          }
          if (draft.selectedExtras) setSelectedExtras(draft.selectedExtras);
          if (draft.orderNote) setOrderNote(draft.orderNote);
        }
      }
    } catch (e) {
      console.warn('Failed to load draft:', e);
    }
  }, [shopId]);

  // 3. Save draft whenever files or extras change
  useEffect(() => {
    if (typeof window === 'undefined' || !shopId) return;
    try {
      const serializableFiles = files.map(({ file, ...rest }) => rest);
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          shopId,
          files: serializableFiles,
          selectedExtras,
          orderNote,
          updatedAt: Date.now(),
        })
      );
    } catch (e) {
      console.warn('Failed to save draft:', e);
    }
  }, [shopId, files, selectedExtras, orderNote]);

  // 4. Shop offerings check
  const availableExtras = useMemo(() => {
    if (!shop?.prices) return [];
    return shop.prices.filter((p) => p.category === 'extra' && p.is_enabled);
  }, [shop]);

  const hasA3Enabled = useMemo(() => {
    if (!shop?.prices) return true;
    return shop.prices.some((p) => p.item_key.includes('a3') && p.is_enabled);
  }, [shop]);

  // 5. File Upload Handler
  const handleFileSelection = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);

    const incoming = Array.from(fileList);

    if (files.length + incoming.length > MAX_FILES_PER_ORDER) {
      setUploadError(`Maximum ${MAX_FILES_PER_ORDER} files per order. You already have ${files.length} files.`);
      return;
    }

    const newFiles: OrderFileItem[] = [];

    for (let i = 0; i < incoming.length; i++) {
      const f = incoming[i];
      const validation = await validateFileMagicBytes(f);

      if (!validation.valid) {
        setUploadError(`${f.name}: ${validation.error || 'Invalid file format.'}`);
        continue;
      }

      let pages = 1;
      let verified = true;
      let errorMsg: string | undefined = undefined;

      if (validation.detectedType === 'pdf') {
        const countRes = await getPdfPageCount(f);
        pages = countRes.pages;
        verified = countRes.verified;
        errorMsg = countRes.error;
      } else if (validation.detectedType === 'docx') {
        // DOCX page counts are client-unreliable
        pages = 1;
        verified = false;
        errorMsg = 'DOCX page count unverified. Please confirm your page count.';
      } else {
        // Images
        pages = 1;
        verified = true;
      }

      let serverFilePath = `uploads/${f.name}`;
      let serverPreviewUrl = f.type.startsWith('image/') ? URL.createObjectURL(f) : undefined;
      let uploadToken: string | undefined = undefined;

      try {
        const formData = new FormData();
        formData.append('file', f);
        formData.append('orderDraftId', `draft_${shopId}`);

        const uploadRes = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });

        if (uploadRes.ok) {
          const uploadData = await uploadRes.json();
          if (uploadData.filePath) serverFilePath = uploadData.filePath;
          if (uploadData.previewUrl) serverPreviewUrl = uploadData.previewUrl;
          if (uploadData.uploadToken) uploadToken = uploadData.uploadToken;
          if (uploadData.verifiedPageCount && validation.detectedType === 'pdf') {
            pages = uploadData.verifiedPageCount;
            verified = Boolean(uploadData.pageCountVerified);
          }
        }
      } catch (uploadErr) {
        console.warn('Server upload fallback to local draft:', uploadErr);
      }

      const fileItem: OrderFileItem = {
        id: `f_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 6)}`,
        file: f,
        file_path: serverFilePath,
        original_name: f.name,
        mime_type: f.type || 'application/octet-stream',
        size_bytes: f.size,
        page_count: pages,
        page_count_verified: verified,
        color_mode: files[0]?.color_mode || 'bw',
        paper_size: files[0]?.paper_size || 'a4',
        sides: files[0]?.sides || 'single',
        copies: files[0]?.copies || 1,
        page_range: 'all',
        upload_status: 'done',
        error_message: errorMsg,
        preview_url: serverPreviewUrl,
        upload_token: uploadToken,
      };

      newFiles.push(fileItem);
    }

    if (newFiles.length > 0) {
      setFiles((prev) => {
        const updated = [...prev, ...newFiles];
        if (!expandedFileId) {
          setExpandedFileId(newFiles[0].id);
        }
        return updated;
      });
    }
  };

  const handleRemoveFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    if (expandedFileId === id) {
      setExpandedFileId(null);
    }
  };

  const updateFileOption = (id: string, updates: Partial<OrderFileItem>) => {
    setFiles((prev) =>
      prev.map((f) => {
        if (applyToAll || f.id === id) {
          return { ...f, ...updates };
        }
        return f;
      })
    );
  };

  // 6. Recalculate price server-side
  useEffect(() => {
    if (!shop || files.length === 0) {
      setPriceCalc(null);
      return;
    }

    let isMounted = true;
    setIsCalculatingPrice(true);
    setPriceWarning(null);

    const timer = setTimeout(async () => {
      try {
        const payloadFiles = files.map((f) => {
          const effectivePages = calculatePagesFromRange(f.page_range, f.page_count);
          return {
            id: f.id,
            page_count: effectivePages,
            copies: f.copies,
            color_mode: f.color_mode,
            paper_size: f.paper_size,
            sides: f.sides,
            page_range: f.page_range,
          };
        });

        const payloadExtras = Object.entries(selectedExtras)
          .filter(([_, qty]) => qty > 0)
          .map(([item_key, quantity]) => ({ item_key, quantity }));

        const res = await fetch('/api/orders/calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            shopId: shop.id,
            files: payloadFiles,
            extras: payloadExtras,
          }),
        });

        const data = await res.json();

        if (isMounted) {
          if (res.ok && data.calculation) {
            setPriceCalc(data.calculation);
          } else {
            setPriceWarning(data.error || 'Shop prices or availability changed.');
          }
        }
      } catch (err: any) {
        if (isMounted) {
          setPriceWarning('Could not compute real-time price.');
        }
      } finally {
        if (isMounted) {
          setIsCalculatingPrice(false);
        }
      }
    }, 280);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [shop, files, selectedExtras]);

  // Navigate to review screen
  const handleProceedToReview = () => {
    if (files.length === 0) {
      setUploadError('Please select at least one document to print.');
      return;
    }
    if (!shop?.is_open) {
      setUploadError('This shop is currently closed and not accepting orders.');
      return;
    }

    router.push(`/customer/order/review?shopId=${shop.id}`);
  };

  if (isLoadingShop) {
    return (
      <MobileShell hideHeader>
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-bold text-slate-500 uppercase">Preparing Print Order...</p>
          </div>
        </div>
      </MobileShell>
    );
  }

  if (!shop) {
    return (
      <MobileShell headerTitle="Shop Unavailable" showBack onBack={() => router.push('/customer')}>
        <div className="flex-1 p-8 text-center space-y-4">
          <p className="text-sm text-slate-500">Shop details could not be loaded.</p>
          <button
            onClick={() => router.push('/customer')}
            className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold"
          >
            Back to Shops
          </button>
        </div>
      </MobileShell>
    );
  }

  return (
    <MobileShell
      headerTitle="Print Order"
      showBack
      onBack={() => router.push(`/customer/shop/${shop.id}`)}
    >
      <div className="flex-1 flex flex-col bg-slate-50 dark:bg-slate-900 pb-36 overflow-y-auto">
        {/* Shop banner header */}
        <div className="p-4 bg-white dark:bg-slate-800/90 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">{shop.name}</h2>
              <p className="text-[11px] text-slate-500 truncate">{shop.address}</p>
            </div>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
              shop.is_open ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-rose-100 text-rose-800'
            }`}
          >
            {shop.is_open ? 'OPEN' : 'CLOSED'}
          </span>
        </div>

        {/* Shop closed warning */}
        {!shop.is_open && (
          <div className="m-4 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>This shop is currently closed. You can configure options, but cannot place the order until it opens.</span>
          </div>
        )}

        {/* Error banner */}
        {uploadError && (
          <div className="mx-4 mt-3 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
            <span>{uploadError}</span>
          </div>
        )}

        {/* File Dropzone & Camera Trigger */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Upload Documents ({files.length}/10)
            </span>
            <span className="text-[10px] text-slate-400">PDF, DOCX, JPG, PNG • Max 25 MB</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Document Picker */}
            <button
              onClick={() => fileInputRef.current?.click()}
              className="p-4 rounded-2xl bg-white dark:bg-slate-800 border-2 border-dashed border-blue-200 dark:border-blue-900/60 hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 transition-all flex flex-col items-center justify-center gap-2 text-center group active:scale-[0.98]"
            >
              <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-white block">Pick Files</span>
                <span className="text-[10px] text-slate-400">From Device</span>
              </div>
            </button>

            {/* Camera Capture */}
            <button
              onClick={() => cameraInputRef.current?.click()}
              className="p-4 rounded-2xl bg-white dark:bg-slate-800 border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 transition-all flex flex-col items-center justify-center gap-2 text-center group active:scale-[0.98]"
            >
              <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 group-hover:scale-110 transition-transform">
                <Camera className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-white block">Take Photo</span>
                <span className="text-[10px] text-slate-400">Camera / Scan</span>
              </div>
            </button>
          </div>

          {/* Hidden inputs */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => {
              handleFileSelection(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              handleFileSelection(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {/* Uploaded Files List & Options */}
        {files.length > 0 && (
          <div className="px-4 space-y-3">
            {/* Global switch: Apply to all */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60">
              <div className="flex items-center gap-2">
                <Copy className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span className="text-xs font-bold text-blue-900 dark:text-blue-300">Apply settings to all {files.length} files</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyToAll}
                  onChange={(e) => setApplyToAll(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {/* Files Accordion List */}
            <div className="space-y-3">
              {files.map((fileItem, idx) => {
                const isExpanded = expandedFileId === fileItem.id;
                const isPdf = fileItem.mime_type.includes('pdf') || fileItem.original_name.endsWith('.pdf');
                const isImage = fileItem.mime_type.startsWith('image/') || /\.(jpg|jpeg|png)$/i.test(fileItem.original_name);
                const isDocx = fileItem.original_name.endsWith('.docx');

                return (
                  <div
                    key={fileItem.id}
                    className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-sm overflow-hidden"
                  >
                    {/* Header Card */}
                    <div
                      onClick={() => setExpandedFileId(isExpanded ? null : fileItem.id)}
                      className="p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* File icon or thumbnail */}
                        <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                          {fileItem.preview_url ? (
                            <img src={fileItem.preview_url} alt="" className="w-full h-full object-cover" />
                          ) : isPdf ? (
                            <FileText className="w-5 h-5 text-rose-500" />
                          ) : isDocx ? (
                            <FileText className="w-5 h-5 text-blue-500" />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-emerald-500" />
                          )}
                        </div>

                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {idx + 1}. {fileItem.original_name}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                            <span>{(fileItem.size_bytes / (1024 * 1024)).toFixed(1)} MB</span>
                            <span>•</span>
                            <span className="font-semibold text-blue-600 dark:text-blue-400">
                              {fileItem.page_count} {fileItem.page_count === 1 ? 'page' : 'pages'}
                            </span>
                            {!fileItem.page_count_verified && (
                              <span className="text-amber-500 text-[10px] font-bold">(Unverified)</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveFile(fileItem.id);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                      </div>
                    </div>

                    {/* Unverified / Error notice */}
                    {fileItem.error_message && (
                      <div className="px-3.5 pb-2">
                        <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 text-amber-800 dark:text-amber-300 text-[11px] flex items-center justify-between gap-2">
                          <span>{fileItem.error_message}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[10px] font-bold">Pages:</span>
                            <input
                              type="number"
                              min={1}
                              max={999}
                              value={fileItem.page_count}
                              onChange={(e) =>
                                updateFileOption(fileItem.id, {
                                  page_count: Math.max(1, parseInt(e.target.value, 10) || 1),
                                  page_count_verified: true,
                                  error_message: undefined,
                                })
                              }
                              className="w-14 p-1 rounded bg-white dark:bg-slate-800 text-center text-xs font-bold border border-amber-300"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Expanded Options */}
                    {isExpanded && (
                      <div className="p-4 pt-1 border-t border-slate-100 dark:border-slate-700/60 space-y-4 bg-slate-50/50 dark:bg-slate-900/30">
                        {/* 1. Color vs B&W */}
                        <div>
                          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1.5">
                            Color Mode
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => updateFileOption(fileItem.id, { color_mode: 'bw' })}
                              className={`p-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition ${
                                fileItem.color_mode === 'bw'
                                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <span>Black & White</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => updateFileOption(fileItem.id, { color_mode: 'color' })}
                              className={`p-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition ${
                                fileItem.color_mode === 'color'
                                  ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white shadow-sm'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <span>Color Print</span>
                            </button>
                          </div>
                        </div>

                        {/* 2. Paper Size: A4 vs A3 */}
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                              Paper Size
                            </label>
                            {!hasA3Enabled && (
                              <span className="text-[10px] text-amber-500 font-semibold">A3 not offered by this shop</span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => updateFileOption(fileItem.id, { paper_size: 'a4' })}
                              className={`p-2.5 rounded-xl text-xs font-bold transition ${
                                fileItem.paper_size === 'a4'
                                  ? 'bg-blue-600 text-white shadow-sm'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <span>Standard A4</span>
                            </button>
                            <button
                              type="button"
                              disabled={!hasA3Enabled}
                              onClick={() => updateFileOption(fileItem.id, { paper_size: 'a3' })}
                              className={`p-2.5 rounded-xl text-xs font-bold transition ${
                                fileItem.paper_size === 'a3'
                                  ? 'bg-blue-600 text-white shadow-sm'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                              } ${!hasA3Enabled ? 'opacity-40 cursor-not-allowed' : ''}`}
                            >
                              <span>Large A3</span>
                            </button>
                          </div>
                        </div>

                        {/* 3. Sides: Single vs Double */}
                        <div>
                          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1.5">
                            Print Sides
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => updateFileOption(fileItem.id, { sides: 'single' })}
                              className={`p-2.5 rounded-xl text-xs font-bold transition ${
                                fileItem.sides === 'single'
                                  ? 'bg-blue-600 text-white shadow-sm'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <span>Single-Sided</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => updateFileOption(fileItem.id, { sides: 'double' })}
                              className={`p-2.5 rounded-xl text-xs font-bold transition ${
                                fileItem.sides === 'double'
                                  ? 'bg-blue-600 text-white shadow-sm'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <span>Double-Sided (Back to Back)</span>
                            </button>
                          </div>
                        </div>

                        {/* 4. Copies & Page Range */}
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          {/* Copies Stepper */}
                          <div>
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1.5">
                              Copies
                            </label>
                            <div className="flex items-center justify-between p-1 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                              <button
                                type="button"
                                onClick={() =>
                                  updateFileOption(fileItem.id, {
                                    copies: Math.max(1, fileItem.copies - 1),
                                  })
                                }
                                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                                {fileItem.copies}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateFileOption(fileItem.id, {
                                    copies: Math.min(100, fileItem.copies + 1),
                                  })
                                }
                                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Page Range */}
                          <div>
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1.5">
                              Pages (e.g. 1-5, 8)
                            </label>
                            <input
                              type="text"
                              value={fileItem.page_range}
                              onChange={(e) => updateFileOption(fileItem.id, { page_range: e.target.value })}
                              placeholder="all"
                              className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Extras Section (Only what shop has enabled) */}
        {availableExtras.length > 0 && files.length > 0 && (
          <div className="p-4 space-y-3">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
              Optional Extras & Finishing
            </span>
            <div className="space-y-2">
              {availableExtras.map((extra) => {
                const qty = selectedExtras[extra.item_key] || 0;
                const isSelected = qty > 0;

                return (
                  <div
                    key={extra.item_key}
                    className={`p-3 rounded-2xl bg-white dark:bg-slate-800 border transition flex items-center justify-between ${
                      isSelected ? 'border-blue-500 ring-1 ring-blue-500/20' : 'border-slate-200/80 dark:border-slate-700'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{extra.label}</p>
                      <p className="text-[11px] text-slate-500">₹{extra.price.toFixed(2)} {extra.unit}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      {isSelected ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedExtras((prev) => ({
                                ...prev,
                                [extra.item_key]: Math.max(0, qty - 1),
                              }))
                            }
                            className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-bold text-xs">{qty}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedExtras((prev) => ({
                                ...prev,
                                [extra.item_key]: qty + 1,
                              }))
                            }
                            className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedExtras((prev) => ({
                              ...prev,
                              [extra.item_key]: 1,
                            }))
                          }
                          className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 text-xs font-bold hover:bg-blue-100 transition"
                        >
                          + Add
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Optional Note for Shop */}
        {files.length > 0 && (
          <div className="p-4 pt-1 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Note for Shopkeeper
              </label>
              <span className="text-[10px] text-slate-400">{orderNote.length}/200</span>
            </div>
            <textarea
              maxLength={200}
              value={orderNote}
              onChange={(e) => setOrderNote(e.target.value)}
              placeholder="e.g. Please print landscape for certificate page, call if any questions..."
              rows={2}
              className="w-full p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}

        {/* Price warning notice */}
        {priceWarning && (
          <div className="mx-4 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>{priceWarning}</span>
          </div>
        )}

        {/* Live Bottom Price Summary & CTA */}
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 max-w-[430px] mx-auto z-30 shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-400 uppercase">Estimated Total</span>
                {isCalculatingPrice && (
                  <RefreshCw className="w-3 h-3 text-blue-500 animate-spin" />
                )}
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-black text-slate-900 dark:text-white">
                  ₹{priceCalc ? priceCalc.total.toFixed(2) : '0.00'}
                </span>
                {priceCalc && (
                  <span className="text-[10px] text-slate-400">
                    (₹{priceCalc.subtotal.toFixed(2)} + ₹{priceCalc.platform_fee.toFixed(2)} fee)
                  </span>
                )}
              </div>
            </div>

            <button
              disabled={files.length === 0 || !shop.is_open || isCalculatingPrice}
              onClick={handleProceedToReview}
              className={`py-3.5 px-6 rounded-2xl font-bold text-sm flex items-center gap-2 transition-all shadow-md ${
                files.length > 0 && shop.is_open
                  ? 'bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white shadow-blue-500/25'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
              }`}
            >
              <span>Review Order</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <p className="text-[10px] text-center text-slate-400">
            🔒 Safe & verified pricing • Payment collected on next step
          </p>
        </div>
      </div>
    </MobileShell>
  );
}

export default function UploadOrderPage() {
  return (
    <Suspense
      fallback={
        <MobileShell hideHeader>
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
          </div>
        </MobileShell>
      }
    >
      <UploadOrderContent />
    </Suspense>
  );
}
