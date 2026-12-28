import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Sparkles,
  CheckCircle2,
  ScanLine,
  CalendarClock,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import { createWorker } from 'tesseract.js';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DealerResponse, ProductResponse } from '../../types/api';
import { generateSkuFromName, parseExpiryDate, parseProductName } from '../../utils/labelParser';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';

interface ProductScannerModalProps {
  open: boolean;
  onClose: () => void;
  dealers: DealerResponse[];
  onCompleted: () => Promise<void>;
}

export function ProductScannerModal({ open, onClose, dealers, onCompleted }: ProductScannerModalProps) {
  const { settings, refreshMeta } = useAuth();
  const toast = useToast();
  const currency = settings?.currency ?? 'NGN';

  const [step, setStep] = useState<'scan' | 'details'>('scan');
  const [sourceMode, setSourceMode] = useState<'camera' | 'upload'>('upload');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [rawText, setRawText] = useState('');

  // Step 1 scanned fields
  const [scannedName, setScannedName] = useState('');
  const [scannedExpiry, setScannedExpiry] = useState('');
  const [scannedSku, setScannedSku] = useState('');
  const [registering, setRegistering] = useState(false);

  // Step 2 registered product + remaining details
  const [registered, setRegistered] = useState<ProductResponse | null>(null);
  const [unit, setUnit] = useState('piece');
  const [category, setCategory] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [initialStock, setInitialStock] = useState('0');
  const [referenceLevel, setReferenceLevel] = useState('');
  const [preferredDealerId, setPreferredDealerId] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setStep('scan');
      setPreviewUrl(null);
      setRawText('');
      setScannedName('');
      setScannedExpiry('');
      setScannedSku('');
      setRegistered(null);
      setCameraError(null);
      setScanProgress(0);
    }
  }, [open]);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setCameraError('Camera access unavailable on this device. Use "Upload Label Photo" or "Scan Sample Label" instead.');
      setSourceMode('upload');
    }
  };

  const runOcr = async (imageSource: string) => {
    setScanning(true);
    setScanProgress(10);
    setPreviewUrl(imageSource);
    try {
      const worker = await createWorker('eng', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            setScanProgress(Math.round(20 + m.progress * 78));
          }
        },
      });
      const { data } = await worker.recognize(imageSource);
      await worker.terminate();

      const text = data.text || '';
      setRawText(text);
      const foundName = parseProductName(text);
      const foundExpiry = parseExpiryDate(text);

      if (foundName) {
        setScannedName(foundName);
        setScannedSku(generateSkuFromName(foundName));
      }
      if (foundExpiry) {
        setScannedExpiry(foundExpiry);
      }

      if (foundName || foundExpiry) {
        toast.success(
          'Label scanned',
          `Detected ${foundName ? `"${foundName}"` : 'text'}${foundExpiry ? ` · Exp ${foundExpiry}` : ''}`
        );
      } else {
        toast.warning('Low OCR clarity', 'No clear name or date detected—you can edit the fields below directly.');
      }
    } catch (err) {
      toast.error('Scan failed', err instanceof Error ? err.message : 'Could not read label image.');
    } finally {
      setScanProgress(100);
      setScanning(false);
    }
  };

  const handleCaptureCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stopCamera();
    runOcr(canvas.toDataURL('image/png'));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        runOcr(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  /** Generates a realistic crisp packaging label with an expiry date ~4 months ahead and runs real OCR on it. */
  const handleSampleLabelScan = () => {
    stopCamera();
    const soon = new Date();
    soon.setMonth(soon.getMonth() + 4);
    const iso = soon.toISOString().slice(0, 10);

    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 280;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 640, 280);
    ctx.strokeStyle = '#0e5542';
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, 616, 256);

    ctx.fillStyle = '#102019';
    ctx.font = 'bold 42px Arial, sans-serif';
    ctx.fillText('Organic Almond Milk 1L', 44, 102);

    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillStyle = '#0e5542';
    ctx.fillText(`EXP: ${iso}`, 44, 178);

    ctx.font = '20px Arial, sans-serif';
    ctx.fillStyle = '#444444';
    ctx.fillText('NET WT 1000ML  BATCH 8842', 44, 228);

    runOcr(canvas.toDataURL('image/png'));
  };

  /** Registers the scanned name & expiry date in the system immediately, then opens Step 2 for units & prices. */
  const handleRegisterScanned = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scannedName.trim()) {
      toast.warning('Product name required', 'Scan a label or enter the product name.');
      return;
    }
    setRegistering(true);
    try {
      const skuToUse = scannedSku.trim() || generateSkuFromName(scannedName);
      const created = await api.createProduct({
        sku: skuToUse,
        name: scannedName.trim(),
        unit: 'piece',
        costPrice: 0,
        sellingPrice: 0,
        openingQuantity: 0,
        referenceLevel: 0,
        expiryDate: scannedExpiry || null,
      });
      setRegistered(created);
      setUnit(created.unit || 'piece');
      setCategory(created.category ?? '');
      setCostPrice('');
      setSellingPrice('');
      setInitialStock('10');
      setReferenceLevel('20');
      setPreferredDealerId('');
      setStep('details');
      toast.success(
        'Product registered from scan!',
        created.expiringSoon || created.expired
          ? `"${created.name}" registered — expiry alert raised (within 1 year). Fill in units & price below.`
          : `"${created.name}" registered. Now complete units, price, and stock.`
      );
      await Promise.all([onCompleted(), refreshMeta()]);
    } catch (err) {
      toast.error('Registration failed', err instanceof Error ? err.message : undefined);
    } finally {
      setRegistering(false);
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registered) return;
    setSavingDetails(true);
    try {
      const qtyToAdd = Number(initialStock || 0);
      const refLvl = referenceLevel !== '' ? Number(referenceLevel) : qtyToAdd;
      await api.updateProduct(registered.id, {
        sku: registered.sku,
        name: registered.name,
        unit: unit.trim() || 'piece',
        category: category.trim() || undefined,
        costPrice: Number(costPrice || 0),
        sellingPrice: Number(sellingPrice || 0),
        referenceLevel: refLvl,
        preferredDealerId: preferredDealerId ? Number(preferredDealerId) : null,
        expiryDate: registered.expiryDate,
      });
      if (qtyToAdd > 0) {
        await api.adjustStock({
          productId: registered.id,
          delta: qtyToAdd,
          reason: 'Initial stock after scan registration',
        });
      }
      toast.success('Product details saved', `${registered.name} is fully configured and ready for sale.`);
      await Promise.all([onCompleted(), refreshMeta()]);
      onClose();
    } catch (err) {
      toast.error('Could not update details', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingDetails(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={step === 'scan' ? 'Scan Product Label to Register' : `Complete Details — ${registered?.name ?? ''}`}
      subtitle={
        step === 'scan'
          ? 'Step 1 of 2: Scan product name and expiration date to register it immediately.'
          : 'Step 2 of 2: Product is registered! Fill in units, prices, and opening stock.'
      }
      size="lg"
    >
      {step === 'scan' ? (
        <div className="space-y-4">
          {/* Source toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex p-1 rounded-xl bg-[#e9f1ed] dark:bg-[#11221b] border border-[#d6e2dc] dark:border-[#1d362c]">
              <button
                type="button"
                onClick={() => {
                  setSourceMode('upload');
                  stopCamera();
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  sourceMode === 'upload' ? 'bg-forest-700 text-white' : 'text-[#4c655a] dark:text-[#8ba89c]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" /> Upload Label Photo
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceMode('camera');
                  startCamera();
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  sourceMode === 'camera' ? 'bg-forest-700 text-white' : 'text-[#4c655a] dark:text-[#8ba89c]'
                }`}
              >
                <Camera className="w-3.5 h-3.5" /> Live Camera
              </button>
            </div>

            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={scanning}
              onClick={handleSampleLabelScan}
              icon={<Sparkles className="w-3.5 h-3.5 text-gold-500" />}
            >
              Test with Sample Label
            </Button>
          </div>

          {cameraError && (
            <div className="p-3 rounded-xl bg-gold-50 dark:bg-amber-950/40 border border-gold-400/40 text-xs text-gold-700 dark:text-amber-300">
              {cameraError}
            </div>
          )}

          {/* Scanner viewfinder / upload zone */}
          {sourceMode === 'camera' ? (
            <div className="relative rounded-2xl overflow-hidden bg-black aspect-video flex items-center justify-center border border-forest-700">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              {cameraActive && (
                <>
                  <div className="absolute inset-6 border-2 border-emerald-400/70 rounded-xl pointer-events-none" />
                  <div className="absolute bottom-4 inset-x-0 flex justify-center">
                    <Button type="button" onClick={handleCaptureCamera} icon={<ScanLine className="w-4 h-4" />}>
                      Capture &amp; Scan Label
                    </Button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <label className="relative overflow-hidden flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border-2 border-dashed border-[#bfd2c8] dark:border-[#244236] bg-[#062018] hover:border-forest-500 cursor-pointer transition-colors min-h-[180px]">
              {previewUrl ? (
                <div className="relative">
                  <img src={previewUrl} alt="Scanned label preview" className="max-h-36 rounded-xl object-contain shadow-lg" />
                  {scanning && (
                    <div
                      className="animate-scan-sweep absolute left-0 right-0 h-0.5 rounded-full pointer-events-none"
                      style={{
                        background: 'linear-gradient(90deg, transparent, #34d399, #f3d88c, #34d399, transparent)',
                        boxShadow: '0 0 16px 3px rgba(52, 211, 153, 0.85)',
                      }}
                    />
                  )}
                </div>
              ) : (
                <>
                  <img
                    src="/images/scanner-ai.jpg"
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
                  />
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{ background: 'linear-gradient(180deg, rgba(4,28,21,0.55) 0%, rgba(4,28,21,0.88) 100%)' }}
                  />
                  <div
                    className="animate-scan-sweep absolute left-8 right-8 h-0.5 rounded-full pointer-events-none"
                    style={{
                      background: 'linear-gradient(90deg, transparent, #34d399, #f3d88c, #34d399, transparent)',
                      boxShadow: '0 0 14px 2px rgba(52, 211, 153, 0.7)',
                    }}
                  />
                  <div className="relative z-10 w-11 h-11 rounded-2xl bg-forest-800/80 border border-emerald-400/40 flex items-center justify-center text-emerald-200 backdrop-blur-sm">
                    <ScanLine className="w-5 h-5" />
                  </div>
                </>
              )}
              <p className="relative z-10 text-xs font-bold text-white drop-shadow">
                {previewUrl ? 'Click to scan another label photo' : 'Click to upload a product label image (JPG / PNG)'}
              </p>
              <p className="relative z-10 text-[11px] text-emerald-100/85">
                OCR automatically extracts the product name and expiration date
              </p>
              <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
            </label>
          )}

          {scanning && (
            <div className="p-3.5 rounded-xl bg-forest-50 dark:bg-forest-950/70 border border-forest-200 dark:border-forest-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-forest-800 dark:text-forest-200">
                <span className="flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Scanning product name &amp; expiry date...
                </span>
                <span className="font-mono">{scanProgress}%</span>
              </div>
              <div className="h-2 rounded-full bg-forest-200 dark:bg-forest-900 overflow-hidden">
                <div className="h-full bg-forest-600 transition-all duration-200" style={{ width: `${scanProgress}%` }} />
              </div>
            </div>
          )}

          {/* Scanned result form */}
          <form onSubmit={handleRegisterScanned} className="space-y-4 pt-2 border-t border-[#e2ece7] dark:border-[#1a3128]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Scanned Product Name *"
                placeholder="e.g. Organic Almond Milk 1L"
                value={scannedName}
                onChange={(e) => {
                  setScannedName(e.target.value);
                  if (!scannedSku) setScannedSku(generateSkuFromName(e.target.value));
                }}
                required
              />
              <Input
                label="Scanned Expiration Date"
                type="date"
                value={scannedExpiry}
                onChange={(e) => setScannedExpiry(e.target.value)}
                hint="Alerts trigger automatically starting 1 year before expiry"
              />
            </div>

            <Input
              label="Auto-Generated SKU (editable)"
              placeholder="ORG-ALM-482"
              value={scannedSku}
              onChange={(e) => setScannedSku(e.target.value)}
            />

            {rawText && (
              <details className="text-[11px] text-[#647d72]">
                <summary className="cursor-pointer font-semibold">View raw scanned label text</summary>
                <pre className="mt-1.5 p-2.5 rounded-lg bg-[#f4f8f6] dark:bg-[#091511] whitespace-pre-wrap font-mono text-[10px]">
                  {rawText.trim()}
                </pre>
              </details>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={registering} disabled={scanning}>
                Register &amp; Fill Pricing / Units
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </form>
        </div>
      ) : (
        /* Step 2: Complete remaining info after system registration */
        <form onSubmit={handleSaveDetails} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-forest-50 dark:bg-forest-950/70 border border-forest-200 dark:border-forest-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-forest-900 dark:text-forest-200 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-forest-600 shrink-0" />
              <span>
                Registered as <strong className="font-mono">{registered?.sku}</strong>
                {registered?.expiryDate ? ` · Expires ${registered.expiryDate}` : ''}
              </span>
            </div>
            {(registered?.expiringSoon || registered?.expired) && (
              <Badge tone={registered.expired ? 'danger' : 'gold'}>
                <CalendarClock className="w-3 h-3" />
                {registered.expired ? 'Expired Alert Raised' : '1-Year Expiry Alert Raised'}
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Unit *"
              placeholder="bottle, carton, bag, box, piece"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              required
            />
            <Input
              label="Category"
              placeholder="Beverages, Groceries, Pharmacy"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
            <Input
              label={`Cost Price (${currency}) *`}
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              value={costPrice}
              onChange={(e) => setCostPrice(e.target.value)}
              required
            />
            <Input
              label={`Selling Price (${currency}) *`}
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              required
            />
            <Input
              label="Initial Stock Units to Add"
              type="number"
              min="0"
              value={initialStock}
              onChange={(e) => setInitialStock(e.target.value)}
            />
            <Input
              label="Full Stock Reference Level"
              type="number"
              min="0"
              value={referenceLevel}
              onChange={(e) => setReferenceLevel(e.target.value)}
            />
            <div className="sm:col-span-2">
              <Select label="Preferred Dealer" value={preferredDealerId} onChange={(e) => setPreferredDealerId(e.target.value)}>
                <option value="">None</option>
                {dealers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#e2ece7] dark:border-[#1a3128]">
            <Button type="button" variant="outline" onClick={onClose}>
              Finish Later
            </Button>
            <Button type="submit" loading={savingDetails}>
              Save Units &amp; Pricing
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
