"use client";
import { LoadingCenter } from "@/components/ui/loading";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { createNextSaleGuard } from "@/lib/pos-next-sale";
import { motion, AnimatePresence } from "framer-motion";
import { Wallet, PiggyBank, Search, ShoppingCart, Plus, Minus, Trash2, User, Tag, Receipt, Banknote, CreditCard, PauseCircle, PlayCircle, Package, X, Check, Loader2, Star, CheckCircle2, Printer, Clock, Delete, Keyboard, Scan, BarChart2, RotateCcw, Settings, Lock, Users, FileText, ShoppingBag, Heart, RefreshCw, TrendingUp, TrendingDown, Menu, Wifi, ChevronRight, ChevronDown, ChevronLeft, AlertCircle, AlertTriangle, ExternalLink, UserCheck, Wrench, Monitor, Gift, Volume2, Hand, PackagePlus, FileCheck, Maximize2, Minimize2, Sparkles, Moon, Sun, MessageCircle, PanelLeftClose, PanelLeft, Landmark, QrCode, ArrowLeftRight, Smartphone, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useCartStore, type HeldBillData } from "@/stores/cart-store";
import { useUIStore } from "@/stores/ui-store";
import { useAuthStore } from "@/stores/auth-store";
import { formatNumber, formatUserRole } from "@/lib/utils";
import { api, tokenStorage } from "@/lib/api";
import { withManagerApproval, ManagerApprovalCancelled } from "@/lib/cash-approval";
import { posCashierStorage, type PosActiveCashier } from "@/lib/pos-cashier";
import { BILL_ONLY_MANAGER_MESSAGE, canSellBillOnlyItems, cartHasBillOnlyItems, rolesFromToken } from "@/lib/pos-custom-items";
import { cn } from "@/lib/utils";
import { useReceiptSettings, notifyReceiptSettingsUpdated, setLocalPosTheme, type ReceiptSettings } from "@/lib/use-receipt-settings";
import { receiptMoney, receiptSoftwareCreditHtml, receiptThemeStyleBlock } from "@/lib/receipt-theme";
import { posUiCssVars, resolvePosUiMode, posExpressCssVars } from "@/lib/pos-ui-theme";
import { POS_COLOR_DEFAULTS, usePosUiColors } from "@/lib/pos-ui-colors";
import { posToolbarBtnStyle } from "@/lib/pos-toolbar-colors";
import { getPosLayoutMeta, getPosLayoutUi } from "@/lib/pos-layouts";
import { POS_LAYOUT_BRAIN } from "@/lib/pos-layout-contract";
import {
  PosProductsPanel,
  type PosProductsPanelCard,
  type PosProductsPanelProduct,
} from "@/components/pos/layouts/pos-products-panel";
import { PosScanBillPanel } from "@/components/pos/layouts/pos-scan-bill-panel";
import { PosCartPanel } from "@/components/pos/layouts/pos-cart-panel";
import { PosLayoutCenterPanel, PosLayoutShell } from "@/components/pos/layouts/pos-layout-shell";
import { PosRetailFeatureBar } from "@/components/pos/layouts/pos-retail-feature-bar";
import { getCardBg, PosProductThumb } from "@/components/pos/shared/pos-product-thumb";
import { usePosTenantSettings } from "@/lib/use-pos-tenant-settings";
import { formatScannerDetail, isScannerActive, usePosPrinterStatus } from "@/lib/use-pos-device-status";
import { openCustomerDisplayFromClick, getCustomerDisplayUrl, CUSTOMER_DISPLAY_WINDOW_NAME, subscribeCustomerDisplayInput, type CustomerDisplayBankPayment, type CustomerDisplayQrPayment } from "@/lib/pos-customer-display";
import { usePosCustomerDisplayPublisher, type ThankYouSale } from "@/lib/use-pos-customer-display-publisher";
import { barcodeLookupCandidates, findAllProductsByBarcodeCode, findProductByBarcodeCode, isLikelyBarcodeScan, matchesCachedBarcode } from "@/lib/pos-barcode";
import { executeReceiptPrint } from "@/lib/receipt-print";
import { cashTenderSuggestions } from "@/lib/pos-cash-tender";
import { resolvePublicAssetUrl } from "@/lib/upload";
import { receiptInvoiceBarcodeHtml } from "@/lib/print-tag-document";
import { useShopWorkspace, hasShopModule } from "@/lib/use-shop-profile";
import { ShopType } from "@/lib/shop-profiles";
import { getReturnReasons, variantDisplayLabel } from "@/lib/shop-vertical";
import { SizeSwapPicker, type SizeSwapOption } from "@/components/clothing/size-swap-picker";
import { APP_NAME } from "@/lib/constants";
import { PosPaymentPanel, buildCheckoutPayments, type PosPaymentState, type PosBankAccountOption } from "@/components/pos/pos-payment-panel";
import { PosWarrantyPanel } from "@/components/pos/pos-warranty-panel";
import { PosQuantityPopup } from "@/components/pos/pos-quantity-popup";
import { bypassesWorkflowApproval, canViewAllPosSales, DISCOUNT_APPROVAL_THRESHOLD_PCT } from "@/lib/workflow-access";
import { calcPosAmountDue, calcPosLineDiscount, calcPosLineNet, calcTierDiscount, posListPrice } from "@/lib/pos-totals";
import { POS_SHORTCUT_SECTIONS } from "@/components/pos/pos-shortcuts";
import { usePosKeyboard } from "@/components/pos/use-pos-keyboard";
import { PosShiftGate } from "@/components/pos/pos-shift-gate";
import { PosCashClose } from "@/components/pos/pos-cash-close";
import { PosTransferFundsModal } from "@/components/pos/pos-transfer-funds-modal";
import { PosCashInModal } from "@/components/pos/pos-cash-in-modal";
import { PosPriceCheckModal } from "@/components/pos/pos-price-check-modal";
import { PosWalletDepositModal } from "@/components/pos/pos-wallet-deposit-modal";
import { PosQuickGrnPanel } from "@/components/pos/pos-quick-grn-panel";
import { newClientRequestId } from "@/lib/submit-key";
import { PosQuickProductPanel } from "@/components/pos/pos-quick-product-panel";
import { PosDemoProductPanel } from "@/components/pos/pos-demo-product-panel";
import { PosReloadPanel } from "@/components/pos/pos-reload-panel";
import { PosQuickExpensePanel } from "@/components/pos/pos-quick-expense-panel";
import { PosNavPopup } from "@/components/pos/pos-nav-popup";
import { PosPromotionsPanel } from "@/components/pos/pos-promotions-panel";
import { PosSalesReportPanel } from "@/components/pos/pos-sales-report-panel";
import {
  readPosSoundAlerts, writePosSoundAlerts,
  readPosTouchMode, writePosTouchMode,
  readPosAllowNegativeStock, writePosAllowNegativeStock,
  readPosWaBillOffer, writePosWaBillOffer,
  readPosSavedTaxRate, writePosSavedTaxRate,
  readPosCartWidth, writePosCartWidth,
  readPosQtyPopup, writePosQtyPopup,
  readPosProductCardSize, writePosProductCardSize, posProductCardSizeVars,
  POS_CART_WIDTH_PRESETS, POS_CART_WIDTH_MIN, POS_CART_WIDTH_MAX,
  POS_PRODUCT_CARD_SIZE_PRESETS,
  type PosProductCardSizeId,
  type PosTenantSettings,
} from "@/lib/pos-settings";
import { businessDay } from "@/lib/business-day";
import { playPosSound } from "@/lib/pos-sound";
import {
  cartQtyToGrams,
  formatPosWeightQty,
  gramsToCartQty,
  isPosWeightedProduct,
  needsPosWeightPopup,
  parseGramsInput,
} from "@/lib/pos-weight";
import type { CartItem, Customer } from "@/types";
import { parseApiList } from "@/lib/parse-api-list";
import { checkoutRequestKey, checkoutSignature, clearCheckoutRequestKey } from "@/lib/pos-checkout-key";
import { createCheckoutLatch } from "@/lib/pos-checkout-latch";
import { isValidCardLast4, receiptPaymentLabel } from "@/lib/card-last4";
import { PosQrPayment } from "@/components/pos/pos-qr-payment";
import { computeQrFee, qrFeeSettingsOf, totalQrFee } from "@/lib/qr-fee";
import { copyText, whatsappShareUrl } from "@/lib/bill-message";

interface POSOverlayProps {
  /** Cashier mode — no ERP shell; exit returns to POS landing only. */
  posOnly?: boolean;
}

interface ProductItem extends PosProductsPanelProduct {
  barcode?: string;
  mrp?: number;
  taxRate?: number;
  size?: string;
  style?: string;
  productKind?: string;
  unit?: string | null;
  allowDecimalSelling?: boolean;
  weightScaleReady?: boolean;
  isScaleBarcode?: boolean;
  scaleBarcode?: string;
  scaleQty?: number;
}

function hasMultiPurchasePrices(p: { purchasePrices?: { sellingPrice: number }[] } | null | undefined) {
  const sells = (p?.purchasePrices ?? [])
    .map((x) => Number(x.sellingPrice))
    .filter((n) => Number.isFinite(n) && n > 0);
  return new Set(sells.map((n) => n.toFixed(2))).size > 1;
}

function mapEntries<K, V>(map: ReadonlyMap<K, V>): [K, V][] {
  return Array.from(map.entries());
}
type AddPopupState = { productName: string; selected: ProductItem; variants: ProductItem[] };
interface CustomerItem { id: string; name: string; phone: string; email?: string; tier?: string; loyaltyPoints: number; walletBalance: number; creditLimit: number; creditBalance: number; }

interface ApiCustomerRow {
  id: string; firstName: string; lastName?: string | null; phone: string; email?: string | null;
  tier?: string; loyaltyPoints?: number; walletBalance?: number; creditLimit?: number; creditBalance?: number;
}

function extractCustomerRows<T>(payload: unknown): T[] {
  return parseApiList<T>(payload);
}

function mapApiCustomer(c: ApiCustomerRow): CustomerItem {
  const name = `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim() || c.phone || "Customer";
  return {
    id: c.id,
    name,
    phone: c.phone,
    email: c.email ?? undefined,
    tier: c.tier?.toLowerCase(),
    loyaltyPoints: c.loyaltyPoints ?? 0,
    walletBalance: c.walletBalance ?? 0,
    creditLimit: c.creditLimit ?? 0,
    creditBalance: c.creditBalance ?? 0,
  };
}

type NewCustPayMode = "7" | "14" | "custom" | "salary";

const posInputStyle: React.CSSProperties = { background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" };
const posMutedLabelStyle: React.CSSProperties = { color: "var(--pos-muted)" };

function posCustomerFormStyles(light: boolean) {
  return {
    label: { color: light ? "#64748b" : "var(--pos-muted)" } as React.CSSProperties,
    title: { color: light ? "#0f172a" : "var(--pos-text)" } as React.CSSProperties,
    input: {
      background: "var(--pos-input)",
      border: "1px solid var(--pos-border)",
      color: light ? "#0f172a" : "var(--pos-text)",
      colorScheme: light ? "light" : "dark",
    } as React.CSSProperties,
    card: {
      background: "var(--pos-panel)",
      borderColor: "var(--pos-border)",
    } as React.CSSProperties,
    chipIdle: {
      background: light ? "#475569" : "var(--pos-elevated)",
      color: "#ffffff",
      border: "none",
    } as React.CSSProperties,
  };
}

function PosNewCustomerCreditFields({
  creditLimit,
  onCreditLimitChange,
  payMode,
  onPayModeChange,
  customDays,
  onCustomDaysChange,
  salaryDate,
  onSalaryDateChange,
  compact,
  lightMode = false,
}: {
  creditLimit: string;
  onCreditLimitChange: (v: string) => void;
  payMode: NewCustPayMode;
  onPayModeChange: (v: NewCustPayMode) => void;
  customDays: string;
  onCustomDaysChange: (v: string) => void;
  salaryDate: string;
  onSalaryDateChange: (v: string) => void;
  compact?: boolean;
  lightMode?: boolean;
}) {
  const s = posCustomerFormStyles(lightMode);
  const chip = (mode: NewCustPayMode, label: string) => (
    <button
      key={mode}
      type="button"
      onClick={() => onPayModeChange(mode)}
      data-pos-on-accent=""
      className={`rounded-xl font-bold transition-all ${compact ? "h-8 px-2.5 text-[10px]" : "h-10 px-3 text-xs"}`}
      style={
        payMode === mode
          ? { background: "var(--pos-accent)", color: "#ffffff" }
          : s.chipIdle
      }
    >
      {label}
    </button>
  );
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className={`font-semibold uppercase tracking-wider block ${compact ? "text-[10px]" : "text-[11px]"}`} style={s.label}>
          Credit Limit (LKR)
        </label>
        <input
          type="number"
          min={0}
          step="0.01"
          value={creditLimit}
          onChange={(e) => onCreditLimitChange(e.target.value)}
          placeholder="0 = no credit"
          className={`w-full px-4 rounded-xl outline-none transition-shadow focus:shadow-[0_0_0_3px_rgba(var(--pos-accent-rgb),0.18)] ${compact ? "h-10 text-sm" : "h-11 text-sm"}`}
          style={s.input}
        />
      </div>
      <div className="space-y-1.5">
        <label className={`font-semibold uppercase tracking-wider block ${compact ? "text-[10px]" : "text-[11px]"}`} style={s.label}>
          Pay days / Salary due
        </label>
        <div className="flex flex-wrap gap-2">
          {chip("7", "7 days")}
          {chip("14", "14 days")}
          {chip("custom", "Custom")}
          {chip("salary", "Salary date")}
        </div>
        {payMode === "custom" && (
          <input
            type="number"
            min={0}
            step={1}
            value={customDays}
            onChange={(e) => onCustomDaysChange(e.target.value)}
            placeholder="Custom days"
            className={`w-full px-4 rounded-xl outline-none mt-1 ${compact ? "h-10 text-sm" : "h-11 text-sm"}`}
            style={s.input}
          />
        )}
        {payMode === "salary" && (
          <input
            type="date"
            value={salaryDate}
            onChange={(e) => onSalaryDateChange(e.target.value)}
            className={`w-full px-4 rounded-xl outline-none mt-1 ${compact ? "h-10 text-sm" : "h-11 text-sm"}`}
            style={s.input}
          />
        )}
      </div>
    </div>
  );
}

type SaleCustomer = { name?: string; firstName?: string; lastName?: string | null; phone?: string };

function formatSaleCustomerName(customer?: SaleCustomer | null): string {
  if (!customer) return "Walk-in";
  if (customer.name?.trim()) return customer.name.trim();
  const full = `${customer.firstName ?? ""} ${customer.lastName ?? ""}`.trim();
  return full || customer.phone || "Walk-in";
}
interface SaleReceipt {
  invoiceNumber: string;
  total: number;
  changeDue: number;
  paymentMethod: string;
  customerName?: string;
  items: { name: string; qty: number; price: number; listUnit?: number; discount?: number }[];
  subtotal: number;
  discount: number;
  tax: number;
  savings?: number;
  cashTendered?: number;
  /** Reprint of an earlier bill: printed as a DUPLICATE COPY (standard: a copy must never pass as a second original). */
  isCopy?: boolean;
}

function receiptItemName(productName: string, variantName?: string) {
  const variant = variantName?.trim();
  const hide = !variant || ["default", "demo", "custom"].includes(variant.toLowerCase());
  return hide ? productName : `${productName} · ${variant}`;
}

function cartLineToReceiptItem(i: {
  productName: string;
  variantName: string;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  discountType: "percentage" | "fixed";
}) {
  const lineDisc = calcPosLineDiscount(i);
  return {
    name: receiptItemName(i.productName, i.variantName),
    qty: i.quantity,
    price: calcPosLineNet(i),
    listUnit: i.unitPrice,
    discount: lineDisc,
  };
}
interface RecentScan { id: string; variantId: string; name: string; variant: string; price: number; qty: number; time: Date; }
interface SaleRow { id: string; invoiceNumber: string; total: number; invoiceDate: string; status: string; paymentMethod?: string; customer?: SaleCustomer | null; _count?: { items: number }; payments?: { method: string }[]; }
interface CustomerBillRow { id: string; invoiceNumber: string; invoiceDate: string; total: number; amountPaid?: number; paymentStatus?: string; status: string; balanceDue?: number; _count?: { items: number }; payments?: { method: string; amount: number }[] }
interface CustomerTopProduct { productName: string; qty: number; spent: number; variantId: string }
interface CustomerHistoryEntry {
  id: string;
  createdAt: string;
  category: string;
  amount: number;
  description: string;
  paymentMethod?: string | null;
  reference?: string | null;
  walletBalanceAfter?: number | null;
  creditBalanceAfter?: number | null;
}
interface CustomerInsight {
  sales: CustomerBillRow[];
  topProducts: CustomerTopProduct[];
  outstandingSales?: CustomerBillRow[];
  totalOrders?: number;
  totalSpent?: number;
  walletBalance?: number;
  creditBalance?: number;
  creditLimit?: number;
  creditAvailable?: number;
}
interface SaleItemDetail { id: string; variantId: string; productId?: string; productName: string; variantName: string; sku: string; quantity: number; unitPrice: number; total: number; size?: string | null; color?: string | null; }
interface SaleDetail { id: string; invoiceNumber: string; total: number; invoiceDate: string; status: string; customer?: SaleCustomer | null; items: SaleItemDetail[]; }
interface ReturnItemSel { qty: number; unitPrice: number; name: string; maxQty: number; }
interface ServerHeldBill { id: string; label?: string | null; data: HeldBillData; createdAt: string; }

const PAY_METHODS = [
  { value: "CASH", label: "Cash", icon: Banknote },
  { value: "CARD", label: "Card", icon: CreditCard },
  { value: "BANK_TRANSFER", label: "Bank", icon: Landmark },
  { value: "QR", label: "QR", icon: QrCode },
  { value: "CHEQUE", label: "Cheque", icon: FileCheck },
  { value: "CUSTOMER_CREDIT", label: "Credit / Wallet", icon: UserCheck },
  { value: "GIFT_VOUCHER", label: "Voucher", icon: Gift },
];

const BASE_NAV_ITEMS = [
  { id:"products", label:"Products", icon: ShoppingBag },
  { id:"quick-product", label:"New Product", icon: PackagePlus },
  { id:"demo-product", label:"Demo Product", icon: Sparkles },
  { id:"reload", label:"Reload", icon: Smartphone },
  { id:"customers", label:"Customers", icon: Users },
  { id:"hold-bills", label:"Hold Bills", icon: PauseCircle },
  { id:"wallet-deposit", label:"Wallet Deposit", icon: PiggyBank },
  { id:"orders", label:"Orders", icon: FileText },
  { id:"vouchers", label:"Vouchers", icon: Gift },
  { id:"quick-grn", label:"Quick GRN", icon: Package },
  { id:"expenses", label:"Expenses", icon: TrendingDown },
  { id:"returns", label:"Returns", icon: RotateCcw, module: "returns" as const },
  { id:"warranty", label:"Warranty", icon: Wrench, module: "warranty" as const },
  { id:"discounts", label:"Discounts", icon: Tag, module: "promotions" as const },
  { id:"reports", label:"Reports", icon: BarChart2 },
  { id:"settings", label:"Settings", icon: Settings },
];
/** Sidebar screens that open in a popup over the billing screen (the rest already have their own popups). */
const POS_POPUP_NAVS = new Set(["customers", "orders", "vouchers", "quick-grn", "returns", "warranty", "discounts", "reports", "settings"]);
const RETAIL_FEATURE_BAR_SKIP = new Set(["demo-product", "reload", "hold-bills", "wallet-deposit"]);
const STATUS_STYLE: Record<string,{bg:string;color:string}> = { COMPLETED:{bg:"#0f2a22",color:"var(--pos-success)"}, PENDING:{bg:"var(--pos-warn-bg)",color:"var(--pos-warn-soft)"}, CANCELLED:{bg:"#3f1515",color:"#f87171"}, REFUNDED:{bg:"#2e1a4a",color:"#c4b5fd"} };
const TIER_COLOR: Record<string,string> = { bronze:"#78716c", silver:"#94a3b8", gold:"#22d3ee", platinum:"#8b5cf6", diamond:"#c084fc" };
const PAYMENT_METHOD_COLOR: Record<string, string> = {
  CASH: "#10b981",
  CARD: "#3b82f6",
  QR: "#a855f7",
  BANK_TRANSFER: "#06b6d4",
  CHEQUE: "#f59e0b",
  WALLET: "#ec4899",
};
const paymentMethodLabel = (method: string) => method.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());


/** Cash keypad: digits plus a quick-cash column (Q0 = exact bill, Q1–Q3 = next notes up). */
const CASH_KEYPAD_ROWS = [["7","8","9","Q0"],["4","5","6","Q1"],["1","2","3","Q2"],["0",".","DEL","Q3"]];

function QuickCashLabel({ index, amount }: { index: number; amount: number }) {
  const text = amount.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (index !== 0) return <span className="tabular-nums">{text}</span>;
  return (
    <span className="flex flex-col items-center leading-tight">
      <span className="text-[10px] font-semibold uppercase tracking-wide opacity-80">Exact</span>
      <span className="tabular-nums text-xs">{text}</span>
    </span>
  );
}

export function POSOverlay({ posOnly = false }: POSOverlayProps) {
  const { posOpen, closePos } = useUIStore();
  const { user } = useAuthStore();
  const { profile, workspace } = useShopWorkspace();
  const returnRequestKeyRef = React.useRef<string | null>(null);
  const showLoyalty = hasShopModule(profile, 'loyalty');
  const [reloadEnabled, setReloadEnabled] = React.useState(true);
  const navItems = React.useMemo(() => BASE_NAV_ITEMS.filter((item) => {
    // Cashier POS: hide ERP reports; keep Settings so cashiers can set PIN / touch / sound / tax
    if (posOnly && item.id === "reports") return false;
    if (item.id === "reload" && !reloadEnabled) return false;
    if (!item.module) return true;
    return hasShopModule(profile, item.module);
  }).map((item) => item.id === 'customers'
    ? { ...item, label: workspace.customerLabel }
    : item), [profile, workspace.customerLabel, posOnly, reloadEnabled]);
  const returnReasons = React.useMemo(() => getReturnReasons(profile.type), [profile.type]);
  const [products, setProducts] = React.useState<ProductItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [categories, setCategories] = React.useState<string[]>(["All"]);
  const [activeCategory, setActiveCategory] = React.useState("All");
  const [search, setSearch] = React.useState("");
  const [productPage, setProductPage] = React.useState(1);
  const [productTotalPages, setProductTotalPages] = React.useState(1);
  const [productTotal, setProductTotal] = React.useState(0);
  const POS_PAGE_SIZE = 20;
  const [activeNav, setActiveNav] = React.useState("products");
  const [sidebarHidden, setSidebarHidden] = React.useState(() => {
    if (typeof window === "undefined") return false;
    try { return localStorage.getItem("pos_sidebar_hidden") === "1"; } catch { return false; }
  });
  const toggleSidebar = React.useCallback(() => {
    setSidebarHidden((prev) => {
      const next = !prev;
      try { localStorage.setItem("pos_sidebar_hidden", next ? "1" : "0"); } catch { /* noop */ }
      return next;
    });
  }, []);
  const [activePayment, setActivePayment] = React.useState("CASH");
  const [numpad, setNumpad] = React.useState("");
  const [checkoutLoading, setCheckoutLoading] = React.useState(false);
  const [checkoutOpen, setCheckoutOpen] = React.useState(false);
  const [showShortcuts, setShowShortcuts] = React.useState(false);
  const [cartCustomerOpen, setCartCustomerOpen] = React.useState(false);
  const [showHeldBills, setShowHeldBills] = React.useState(false);
  const [showReload, setShowReload] = React.useState(false);
  const [showQuickProduct, setShowQuickProduct] = React.useState(false);
  const [showDemoProduct, setShowDemoProduct] = React.useState(false);
  const [reloadPhone, setReloadPhone] = React.useState("");
  const [customerSearch, setCustomerSearch] = React.useState("");
  const [customers, setCustomers] = React.useState<CustomerItem[]>([]);
  const [customerLoading, setCustomerLoading] = React.useState(false);
  const [selectedCartIdx, setSelectedCartIdx] = React.useState(-1);
  const [focusedProductIdx, setFocusedProductIdx] = React.useState(-1);
  const [focusedHeldIdx, setFocusedHeldIdx] = React.useState(0);
  const [focusedCustomerIdx, setFocusedCustomerIdx] = React.useState(0);
  const [scanFlash, setScanFlash] = React.useState(false);
  const [lastScanAt, setLastScanAt] = React.useState<Date | null>(null);
  const [lastAddedVariantId, setLastAddedVariantId] = React.useState<string | undefined>();
  const [thankYouSale, setThankYouSale] = React.useState<ThankYouSale | null>(null);
  const [waBillEnabled, setWaBillEnabled] = React.useState(() => readPosWaBillOffer());
  const [recentScans, setRecentScans] = React.useState<RecentScan[]>([]);
  const [selectedProductName, setSelectedProductName] = React.useState<string | null>(null);
  const [now, setNow] = React.useState(new Date());
  const [todayStats, setTodayStats] = React.useState<{
    sales: number;
    orders: number;
    items: number;
    byCounter: { name: string; code: string; orders: number; amount: number }[];
  }>({ sales: 0, orders: 0, items: 0, byCounter: [] });
  const [drawerCash, setDrawerCash] = React.useState<number | null>(null);
  const [liked, setLiked] = React.useState<Set<string>>(new Set());
  const [orders, setOrders] = React.useState<SaleRow[]>([]);
  const [ordersLoading, setOrdersLoading] = React.useState(false);
  const [reprintingId, setReprintingId] = React.useState<string | null>(null);
  const [touchMode, setTouchMode] = React.useState(false);
  const [cartWidth, setCartWidth] = React.useState(() => readPosCartWidth());
  const [productCardSize, setProductCardSize] = React.useState<PosProductCardSizeId>(() => readPosProductCardSize());
  const cartResizeRef = React.useRef<{ startX: number; startW: number } | null>(null);
  const [confirmQtyPopup, setConfirmQtyPopup] = React.useState(() => readPosQtyPopup());
  const [soundAlerts, setSoundAlerts] = React.useState(true);
  const [addPopup, setAddPopup] = React.useState<AddPopupState | null>(null);
  const [editingCartQtyIdx, setEditingCartQtyIdx] = React.useState<number | null>(null);
  const [editingCartQtyRaw, setEditingCartQtyRaw] = React.useState("");
  const cashPanelRef = React.useRef<HTMLDivElement>(null);
  const cartCustomerSearchRef = React.useRef<HTMLInputElement>(null);
  const cartCustomerDropdownRef = React.useRef<HTMLDivElement>(null);
  const inlineCustomerSearchRef = React.useRef<HTMLInputElement>(null);
  const [helpers, setHelpers] = React.useState<{ id: string; firstName: string; lastName: string; commissionRate: number }[]>([]);
  const [helperEmployeeId, setHelperEmployeeId] = React.useState("");
  const [giftVoucherCode, setGiftVoucherCode] = React.useState("");
  const [chequeNumber, setChequeNumber] = React.useState("");
  const [cardLast4, setCardLast4] = React.useState("");
  const [payBankAccountId, setPayBankAccountId] = React.useState("");
  const [payQrCodeId, setPayQrCodeId] = React.useState("");
  // What the QR panel shows (selected QR / bank account / exact amount): mirrored to the Customer Display.
  const [qrDisplay, setQrDisplay] = React.useState<CustomerDisplayQrPayment | null>(null);
  const [bankAccounts, setBankAccounts] = React.useState<PosBankAccountOption[]>([]);
  const [voucherIssueAmt, setVoucherIssueAmt] = React.useState("");
  const [voucherIssueName, setVoucherIssueName] = React.useState("");
  const [voucherBusy, setVoucherBusy] = React.useState(false);
  const [vouchers, setVouchers] = React.useState<{ id: string; code: string; balance: number; initialAmount: number; status: string }[]>([]);
  const [inlineCustomerSearch, setInlineCustomerSearch] = React.useState("");
  const [inlineCustomers, setInlineCustomers] = React.useState<CustomerItem[]>([]);
  const [inlineCustLoading, setInlineCustLoading] = React.useState(false);
  const [customerInsight, setCustomerInsight] = React.useState<CustomerInsight | null>(null);
  const [customerInsightLoading, setCustomerInsightLoading] = React.useState(false);
  const [customerInsightError, setCustomerInsightError] = React.useState(false);
  const [customerHistory, setCustomerHistory] = React.useState<CustomerHistoryEntry[]>([]);
  const [customerHistoryCursor, setCustomerHistoryCursor] = React.useState<string | null>(null);
  const [customerHistoryHasMore, setCustomerHistoryHasMore] = React.useState(false);
  const [customerHistoryFull, setCustomerHistoryFull] = React.useState(false);
  const [customerHistoryBranchScope, setCustomerHistoryBranchScope] = React.useState<{ walletAndCreditEntriesOmitted: boolean; balancesAreAllBranches: boolean } | null>(null);
  const [customerHistoryLoading, setCustomerHistoryLoading] = React.useState(false);
  const [customerHistoryError, setCustomerHistoryError] = React.useState(false);
  const customerInsightRequestId = React.useRef(0);
  const [previewCustomerId, setPreviewCustomerId] = React.useState<string | null>(null);
  const [partialPayAmount, setPartialPayAmount] = React.useState("");
  const [creditPayAmount, setCreditPayAmount] = React.useState("");
  const [creditPayMethod, setCreditPayMethod] = React.useState("CASH");
  const [creditPayChequeNumber, setCreditPayChequeNumber] = React.useState("");
  const [creditPayCardLast4, setCreditPayCardLast4] = React.useState("");
  const [creditPayChequeDue, setCreditPayChequeDue] = React.useState("");
  const [creditPayBusy, setCreditPayBusy] = React.useState(false);
  const [cartNotes, setCartNotes] = React.useState("");
  const [discountInput, setDiscountInput] = React.useState("");
  // (priceOverrideReasonRef is cleared when the cart empties, see the effect after the cart store)
  // Selling above MRP (manager/admin override) needs a written reason; the API refuses the sale without one.
  const [priceReasonOpen, setPriceReasonOpen] = React.useState(false);
  const [priceReasonDraft, setPriceReasonDraft] = React.useState("");
  const priceOverrideReasonRef = React.useRef("");
  const [discountEditType, setDiscountEditType] = React.useState<"percentage" | "fixed">("percentage");
  const [pendingDiscountApproval, setPendingDiscountApproval] = React.useState<{
    entityId: string;
    value: number;
    type: "percentage" | "fixed";
    /** Equivalent % of subtotal (for display / threshold). */
    percent: number;
  } | null>(null);
  const adminBypass = bypassesWorkflowApproval(user?.role);
  const [showNewCust, setShowNewCust] = React.useState(false);
  const [cartShowNewCust, setCartShowNewCust] = React.useState(false);
  const [newCustFirst, setNewCustFirst] = React.useState("");
  const [newCustLast, setNewCustLast] = React.useState("");
  const [newCustPhone, setNewCustPhone] = React.useState("");
  const [newCustEmail, setNewCustEmail] = React.useState("");
  const [newCustCreditLimit, setNewCustCreditLimit] = React.useState("");
  const [newCustPayMode, setNewCustPayMode] = React.useState<"7" | "14" | "custom" | "salary">("7");
  const [newCustCustomDays, setNewCustCustomDays] = React.useState("");
  const [newCustSalaryDate, setNewCustSalaryDate] = React.useState("");
  const [newCustSaving, setNewCustSaving] = React.useState(false);
  const [returnStep, setReturnStep] = React.useState<"search"|"items"|"confirm"|"done">("search");
  const [returnQuery, setReturnQuery] = React.useState("");
  const [returnSearchRes, setReturnSearchRes] = React.useState<SaleRow[]>([]);
  const [returnSearchLoading, setReturnSearchLoading] = React.useState(false);
  const [returnSale, setReturnSale] = React.useState<SaleDetail | null>(null);
  const [returnSaleLoading, setReturnSaleLoading] = React.useState(false);
  const [returnItems, setReturnItems] = React.useState<Map<string, ReturnItemSel>>(new Map());
  const [returnReason, setReturnReason] = React.useState("");
  const [returnNotes, setReturnNotes] = React.useState("");
  const [returnRestock, setReturnRestock] = React.useState(true);
  // Exchange settlement: how a balance the customer owes is paid; what happens to an excess
  const [exchPayMethod, setExchPayMethod] = React.useState<"CASH"|"CARD"|"QR"|"BANK_TRANSFER">("CASH");
  const [exchPayAmount, setExchPayAmount] = React.useState("");
  const [exchPayLast4, setExchPayLast4] = React.useState("");
  const [exchPayBank, setExchPayBank] = React.useState("");
  const [exchExcessAs, setExchExcessAs] = React.useState<"REFUND"|"STORE_CREDIT">("REFUND");
  const [returnSubmitting, setReturnSubmitting] = React.useState(false);
  const [returnResult, setReturnResult] = React.useState<{returnNumber:string;refundAmount:number;status?:string;settlement?:{due:number;change:number;excess:number;excessAs:"REFUND"|"STORE_CREDIT"|null;collected:{method:string;amount:number}[]}|null}|null>(null);
  const [returnType, setReturnType] = React.useState<"RETURN"|"EXCHANGE">("RETURN");
  const [exchangeItems, setExchangeItems] = React.useState<Map<string, ReturnItemSel>>(new Map());
  const [exchangeSearch, setExchangeSearch] = React.useState("");
  const [warrantySaleId, setWarrantySaleId] = React.useState<string | null>(null);
  const [shiftReady, setShiftReady] = React.useState(false);
  const [showCashClose, setShowCashClose] = React.useState(false);
  const [showTransferFunds, setShowTransferFunds] = React.useState(false);
  const [showCashIn, setShowCashIn] = React.useState(false);
  const [showPriceCheck, setShowPriceCheck] = React.useState(false);
  const [showQuickExpense, setShowQuickExpense] = React.useState(false);
  const [showWalletDeposit, setShowWalletDeposit] = React.useState(false);
  const [pinLocked, setPinLocked] = React.useState(false);
  const [pinEntry, setPinEntry] = React.useState("");
  const [pinError, setPinError] = React.useState(false);
  const [pinBusy, setPinBusy] = React.useState(false);
  const [hasServerPin, setHasServerPin] = React.useState(false);
  const [activeCashier, setActiveCashier] = React.useState<PosActiveCashier | null>(null);
  // Whole-shop bill list for the person at the till: the PIN-unlocked cashier's roles when one is signed in
  // (same rule as the API), else the terminal login's.
  const viewAllSales = activeCashier && activeCashier.id !== user?.id && Array.isArray(activeCashier.roleTypes)
    ? activeCashier.roleTypes.some((r) => canViewAllPosSales(r))
    : canViewAllPosSales(user?.role);
  // Latest lockCashier, for the POS-open effect declared above it.
  const lockCashierRef = React.useRef<((reason?: unknown) => Promise<void>) | null>(null);
  const [settingNewPin, setSettingNewPin] = React.useState("");
  const [settingConfirmPin, setSettingConfirmPin] = React.useState("");
  const [dayEndLoading, setDayEndLoading] = React.useState(false);
  const [showDayEnd, setShowDayEnd] = React.useState(false);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [dayEndSummary, setDayEndSummary] = React.useState<{
    date: string;
    totalSales: number;
    totalRevenue: number;
    totalTax: number;
    totalDiscount: number;
    byPaymentMethod: Record<string, number>;
    openingBalance?: number;
    income?: number;
    expenses?: number;
    netIncome?: number;
    supplierPayments?: number;
    cashSupplierPayments?: number;
    cash?: {
      shiftOpen: boolean;
      openingFloat: number | null;
      cashSalesNet: number;
      cashTendered: number;
      changeGiven: number;
      cashIn: number;
      cashOut: number;
      cashExpenses?: number;
      cashSupplierPayments?: number;
      refunds: number;
      expectedInDrawer: number | null;
    };
  } | null>(null);
  const [serverHeldBills, setServerHeldBills] = React.useState<ServerHeldBill[]>([]);
  const [holdsLoading, setHoldsLoading] = React.useState(false);
  const [payState, setPayState] = React.useState<PosPaymentState>({
    splitMode: false,
    paymentLines: [{ method: "CASH", amount: "" }],
    allowPartial: false,
    couponCode: "",
    couponDiscount: 0,
    tierDiscountPct: 0,
    currency: "LKR",
  });
  const { settings: receiptSettings } = useReceiptSettings();
  const [posColors, setPosColors] = usePosUiColors();
  const { posLayout, settings: posTenantSettings, reload: reloadPosTenantSettings } = usePosTenantSettings(posOpen);
  const posLayoutMeta = getPosLayoutMeta(posLayout);
  const posLayoutUi = getPosLayoutUi(posLayout);
  const { display: printerStatus, refresh: refreshPrinterStatus } = usePosPrinterStatus(posOpen, receiptSettings);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const discountInputRef = React.useRef<HTMLInputElement>(null);
  const couponInputRef = React.useRef<HTMLInputElement>(null);
  const partialPayInputRef = React.useRef<HTMLInputElement>(null);
  const giftVoucherInputRef = React.useRef<HTMLInputElement>(null);
  const chequeInputRef = React.useRef<HTMLInputElement>(null);
  const cardLast4Ref = React.useRef<HTMLInputElement>(null);
  /** P-F11: synchronous guard — `checkoutLoading` is state and lags a render, so a double trigger could start two checkouts. */
  const checkoutLatchRef = React.useRef(createCheckoutLatch());
  /** P-F8: invoice number of a sale the server has CONFIRMED but whose on-screen finishing has not completed yet. */
  const saleConfirmedRef = React.useRef<string | null>(null);
  const checkoutConfirmRef = React.useRef<HTMLButtonElement>(null);
  const barcodeBuffer = React.useRef(""); const lastKeyTime = React.useRef(0); const barcodeTimer = React.useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const { items, customer, discount, discountType, taxRate, couponCode, loyaltyPointsToRedeem, addItem, updateQuantity, removeItem, setCustomer, setDiscount, setCoupon, setTaxRate, setLoyaltyPoints, clearCart, loadFromHeldBill, getHoldPayload, activeHeldBillId, subtotal, discountAmount, taxAmount, total, itemCount, allowNegativeStock, setAllowNegativeStock } = useCartStore();
  React.useEffect(() => { if (!items.length) priceOverrideReasonRef.current = ""; }, [items.length]);
  const taxEnabled = taxRate > 0;

  React.useEffect(() => {
    if (!posOpen || !posLayoutUi.retailUi) return;
    try {
      if (localStorage.getItem("pos_sidebar_hidden") == null) {
        setSidebarHidden(true);
      }
    } catch {
      setSidebarHidden(true);
    }
  }, [posOpen, posLayoutUi.retailUi]);

  React.useEffect(() => { if (!posOpen) setShiftReady(false); }, [posOpen]);
  const markShiftReady = React.useCallback(() => setShiftReady(true), []);

  React.useEffect(() => {
    if (!posOpen) return;
    api.get<{ currency?: string }>("/tenants/me")
      .then((r) => setPayState((s) => ({ ...s, currency: r.data?.currency ?? "LKR" })))
      .catch(() => {});
  }, [posOpen]);

  React.useEffect(() => {
    if (activeNav === "quick-grn") setCheckoutOpen(false);
  }, [activeNav]);

  const patchPayState = React.useCallback((patch: Partial<PosPaymentState>) => {
    setPayState((s) => ({ ...s, ...patch }));
  }, []);

  const onCouponChange = React.useCallback((code: string | null, discountAmt: number) => {
    setCoupon(code);
    patchPayState({ couponDiscount: discountAmt, couponCode: code ?? "" });
  }, [setCoupon, patchPayState]);

  const toggleCheckoutPartial = React.useCallback(() => {
    patchPayState({ allowPartial: !payState.allowPartial });
  }, [payState.allowPartial, patchPayState]);

  const toggleCheckoutSplit = React.useCallback(() => {
    setPayState((s) => ({
      ...s,
      splitMode: !s.splitMode,
      paymentLines: !s.splitMode
        ? [{ method: "CASH", amount: "" }, { method: "CARD", amount: "" }]
        : [{ method: "CASH", amount: "" }],
    }));
  }, []);

  const focusCheckoutCoupon = React.useCallback(() => {
    couponInputRef.current?.focus();
    couponInputRef.current?.select();
  }, []);

  const focusCheckoutPartialPay = React.useCallback(() => {
    partialPayInputRef.current?.focus();
    partialPayInputRef.current?.select();
  }, []);

  const setQuickCash = React.useCallback((amt: number) => {
    const s = String(amt);
    setNumpad(s);
    setPartialPayAmount(s);
  }, []);

  const focusCheckoutGiftOrCheque = React.useCallback(() => {
    if (activePayment === "GIFT_VOUCHER") {
      giftVoucherInputRef.current?.focus();
      giftVoucherInputRef.current?.select();
      return;
    }
    if (activePayment === "CHEQUE") {
      chequeInputRef.current?.focus();
      chequeInputRef.current?.select();
      return;
    }
    if (activePayment === "CARD") {
      cardLast4Ref.current?.focus();
      cardLast4Ref.current?.select();
      return;
    }
    setActivePayment("GIFT_VOUCHER");
    requestAnimationFrame(() => {
      giftVoucherInputRef.current?.focus();
      giftVoucherInputRef.current?.select();
    });
  }, [activePayment]);

  React.useEffect(() => {
    if (!checkoutOpen || activePayment !== "CARD") return;
    const t = setTimeout(() => {
      const el = cardLast4Ref.current;
      if (!el) return;
      el.focus();
      // Only select-all when empty so ← → can move the caret while editing
      if (!el.value) el.select();
    }, 50);
    return () => clearTimeout(t);
  }, [checkoutOpen, activePayment]);

  const setExactCashTender = React.useCallback(() => {
    const s = String(Math.round(total() * 100) / 100);
    setNumpad(s);
    setPartialPayAmount(s);
  }, [total]);

  const openCashClose = React.useCallback(() => setShowCashClose(true), []);
  const closeCashClose = React.useCallback(() => setShowCashClose(false), []);
  const closeTransferFunds = React.useCallback(() => setShowTransferFunds(false), []);

  const applyCartDiscount = React.useCallback(async () => {
    const v = parseFloat(discountInput) || 0;
    const type = discountEditType;
    if (v <= 0) {
      setDiscount(0, "percentage");
      setDiscountInput("");
      setPendingDiscountApproval(null);
      toast.info("Discount cleared");
      return;
    }

    const sub = subtotal();
    if (type === "percentage") {
      if (v > 100) {
        toast.error("Discount cannot exceed 100%");
        return;
      }
    } else if (v > sub + 0.001) {
      toast.error("Fixed discount cannot exceed subtotal");
      return;
    }

    const discAmt = type === "percentage" ? sub * (v / 100) : v;
    const equivalentPct = sub > 0 ? (discAmt / sub) * 100 : (type === "percentage" ? v : 100);
    // Owner decision: no manager approval for POS discounts.
    const needsApproval = false as boolean;

    if (needsApproval) {
      const label = type === "percentage" ? `${v}%` : `LKR ${formatNumber(v)}`;
      const reason = window.prompt(
        `Discount ${label} requires manager approval (over ${DISCOUNT_APPROVAL_THRESHOLD_PCT}%). Enter reason:`,
      );
      if (!reason?.trim()) {
        toast.error("Reason is required for manager approval");
        return;
      }
      try {
        const res = await api.post<{ entityId: string; status: string }>("/workflows/discount-request", {
          amount: discAmt,
          discountPercent: Math.round(equivalentPct * 100) / 100,
          reason: reason.trim(),
          cartTotal: sub,
        });
        const inst = res.data;
        setPendingDiscountApproval({
          entityId: inst.entityId,
          value: v,
          type,
          percent: Math.round(equivalentPct * 100) / 100,
        });
        setDiscount(0, "percentage");
        toast.info("Discount sent for manager approval — waiting…");
      } catch (e: unknown) {
        toast.error((e as Error).message ?? "Failed to submit discount for approval");
      }
      return;
    }

    setPendingDiscountApproval(null);
    setDiscount(v, type);
    setDiscountInput(String(v));
    if (type === "percentage") {
      toast.success(`${v}% discount applied — LKR ${formatNumber(discAmt)} off`);
    } else {
      toast.success(`LKR ${formatNumber(v)} discount applied`);
    }
  }, [discountInput, discountEditType, adminBypass, subtotal, setDiscount]);

  React.useEffect(() => {
    if (!pendingDiscountApproval?.entityId) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await api.get<{ status: string }>(
          `/workflows/instances/DiscountRequest/${pendingDiscountApproval.entityId}`,
        );
        if (cancelled) return;
        const status = res.data?.status;
        if (status === "APPROVED") {
          setDiscount(pendingDiscountApproval.value, pendingDiscountApproval.type);
          setDiscountEditType(pendingDiscountApproval.type);
          setPendingDiscountApproval(null);
          setDiscountInput(String(pendingDiscountApproval.value));
          const label =
            pendingDiscountApproval.type === "percentage"
              ? `${pendingDiscountApproval.value}%`
              : `LKR ${formatNumber(pendingDiscountApproval.value)}`;
          toast.success(`${label} discount approved and applied`);
        } else if (status === "REJECTED" || status === "CANCELLED") {
          setPendingDiscountApproval(null);
          toast.error("Discount request was rejected");
        }
      } catch {
        /* ignore transient poll errors */
      }
    };
    poll();
    const timer = setInterval(poll, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pendingDiscountApproval, setDiscount]);

  const loadTodayStats = React.useCallback(async () => {
    try {
      const [sumR, activeR] = await Promise.all([
        api.get<{
          totalSales: number;
          totalRevenue: number;
          totalItems?: number;
          byCounter?: { name: string; code: string; orders: number; amount: number }[];
          /** Managers / admins: the whole shop day across every counter and cashier. */
          allCounters?: {
            totalSales: number;
            totalRevenue: number;
            totalItems: number;
            byCounter: { name: string; code: string; orders: number; amount: number }[];
          } | null;
          cash?: { expectedInDrawer?: number };
        }>("/pos/summary"),
        shiftReady ? api.get<{ status?: string; summary?: { expectedCash: number } } | null>("/cash/active").catch(() => ({ data: null })) : Promise.resolve({ data: null }),
      ]);
      const d = sumR.data;
      // Managers / admins see every counter for the whole day; cashiers see their own shift.
      const view = d.allCounters ?? {
        totalRevenue: d.totalRevenue ?? 0,
        totalSales: d.totalSales ?? 0,
        totalItems: d.totalItems ?? 0,
        byCounter: d.byCounter ?? [],
      };
      setTodayStats({
        sales: view.totalRevenue ?? 0,
        orders: view.totalSales ?? 0,
        items: view.totalItems ?? 0,
        byCounter: view.byCounter ?? [],
      });
      const active = activeR.data;
      if (active?.status === "OPEN" && active.summary?.expectedCash != null) {
        setDrawerCash(active.summary.expectedCash);
      } else if (d.cash?.expectedInDrawer != null) {
        setDrawerCash(d.cash.expectedInDrawer);
      } else {
        setDrawerCash(null);
      }
    } catch {
      /* keep last known stats */
    }
  }, [shiftReady]);

  const loadHeldBills = React.useCallback(async () => {
    setHoldsLoading(true);
    try {
      const r = await api.get<ServerHeldBill[]>("/pos/hold");
      setServerHeldBills(Array.isArray(r.data) ? r.data : []);
    } catch {
      toast.error("Failed to load held bills");
    } finally {
      setHoldsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if ((activePayment === "CASH" || activePayment === "CUSTOMER_CREDIT") && payState.allowPartial) {
      setPartialPayAmount(numpad);
    }
  }, [numpad, activePayment, payState.allowPartial]);
  React.useEffect(() => { if (!posOpen) return; const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, [posOpen]);
  React.useEffect(() => { if (items.length === 0) setCheckoutOpen(false); }, [items.length]);
  React.useEffect(() => {
    if (!checkoutOpen) return;
    const el = document.activeElement as HTMLElement | null;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) {
      el.blur();
    }
    if ((customer?.creditLimit ?? 0) > 0) {
      patchPayState({ allowPartial: true });
    }
    requestAnimationFrame(() => cashPanelRef.current?.focus());
  }, [checkoutOpen, customer?.creditLimit, patchPayState]);

  React.useEffect(() => {
    // Checkout (QR / bank tenders) and the Returns screen (exchange balance paid by QR / bank)
    if (!checkoutOpen && activeNav !== "returns") return;
    let cancelled = false;
    void (async () => {
      try {
        const r = await api.get<PosBankAccountOption[] | { data: PosBankAccountOption[] }>("/accounting/bank-accounts");
        const rows = parseApiList<PosBankAccountOption>(r.data);
        const active = rows.filter((b) => b.isActive !== false);
        if (cancelled) return;
        setBankAccounts(active);
        setPayBankAccountId((prev) => {
          if (prev && active.some((b) => b.id === prev)) return prev;
          return active[0]?.id ?? "";
        });
      } catch {
        if (!cancelled) setBankAccounts([]);
      }
    })();
    return () => { cancelled = true; };
  }, [checkoutOpen, activeNav]);

  const loadProducts = React.useCallback(async (opts?: {
    silent?: boolean;
    page?: number;
    search?: string;
    category?: string;
  }) => {
    if (!opts?.silent) setLoading(true);
    const page = Math.max(1, opts?.page ?? productPage);
    const q = (opts?.search ?? search).trim();
    const cat = opts?.category ?? activeCategory;
    try {
      const params = new URLSearchParams({
        limit: String(POS_PAGE_SIZE),
        page: String(page),
      });
      if (q) params.set("search", q);
      if (cat && cat !== "All") params.set("category", cat);
      type PagePayload = {
        items: ProductItem[];
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        categories?: string[];
      };
      const r = await api.get<ProductItem[] | PagePayload>(`/pos/products?${params.toString()}`);
      const raw = r.data;
      if (Array.isArray(raw)) {
        setProducts(raw);
        setProductPage(1);
        setProductTotalPages(1);
        setProductTotal(raw.length);
        setCategories(["All", ...Array.from(new Set(raw.map((p) => p.category).filter(Boolean)))]);
      } else {
        const items = Array.isArray(raw?.items) ? raw.items : [];
        setProducts(items);
        setProductPage(raw?.page ?? page);
        setProductTotalPages(Math.max(1, raw?.totalPages ?? 1));
        setProductTotal(raw?.total ?? items.length);
        if (raw?.categories?.length) {
          setCategories(["All", ...raw.categories.filter(Boolean)]);
        }
      }
    } catch {
      if (!opts?.silent) toast.error("Failed to load products");
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, [productPage, search, activeCategory]);

  // Server-paginated catalog: reload page 1 when search / category changes
  React.useEffect(() => {
    if (!posOpen || !shiftReady) return;
    const q = search.trim();
    // Don't hammer API while typing a barcode scan into the search box
    if (q.length > 0 && q.length < 2 && !isLikelyBarcodeScan(q)) return;
    const handle = window.setTimeout(() => {
      void loadProducts({ page: 1, search: q, category: activeCategory });
    }, q ? 280 : 0);
    return () => window.clearTimeout(handle);
  }, [search, activeCategory, posOpen, shiftReady]); // eslint-disable-line react-hooks/exhaustive-deps -- loadProducts identity changes often

  const applySoldStockLocally = React.useCallback((sold: { variantId: string; quantity: number }[]) => {
    if (!sold.length) return;
    const byId = new Map<string, number>();
    for (const row of sold) {
      byId.set(row.variantId, (byId.get(row.variantId) ?? 0) + row.quantity);
    }
    setProducts((prev) =>
      prev.map((p) => {
        const qty = byId.get(p.variantId);
        if (!qty) return p;
        const next = Math.max(0, p.stock - qty);
        return { ...p, stock: next };
      }),
    );
  }, []);

  const handleHoldBill = React.useCallback(async () => {
    if (!items.length) { toast.info("Cart is empty"); return; }
    try {
      if (activeHeldBillId) {
        await api.delete(`/pos/hold/${activeHeldBillId}`);
      }
      const payload = getHoldPayload();
      await api.post("/pos/hold", {
        label: `Hold ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
        data: payload,
      });
      clearCart();
      setCartNotes("");
      setDiscountInput("");
      setDiscountEditType("percentage");
      await loadHeldBills();
      await loadProducts();
      toast.success("Bill held — stock reserved");
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Failed to hold bill");
    }
  }, [items.length, activeHeldBillId, getHoldPayload, clearCart, loadHeldBills, loadProducts]);

  const handleRestoreHeldBill = React.useCallback(async (bill: ServerHeldBill) => {
    if (items.length > 0 && activeHeldBillId !== bill.id) {
      toast.error("Clear or checkout the current cart before restoring another hold");
      return;
    }
    loadFromHeldBill(bill.data, bill.id);
    // A held bill keeps the prices of the moment it was held. Bring catalog lines up to today's selling price (the page of
    // products on screen is the source) and tell the cashier, so a price changed meanwhile is not sold at the old figure.
    {
      const current = new Map(products.map((p) => [p.variantId, p.unitPrice]));
      const changed: string[] = [];
      useCartStore.setState((st) => ({
        items: st.items.map((it) => {
          const now = it.isCustom ? undefined : current.get(it.variantId);
          if (now == null || !(now > 0) || Math.abs(now - it.unitPrice) < 0.005) return it;
          changed.push(`${it.productName}: ${formatNumber(it.unitPrice)} → ${formatNumber(now)}`);
          return { ...it, unitPrice: now };
        }),
      }));
      if (changed.length) toast.info(`Prices updated to today's: ${changed.slice(0, 3).join("; ")}${changed.length > 3 ? ` (+${changed.length - 3} more)` : ""}`, { duration: 7000 });
    }
    setCartNotes(bill.data.notes ?? "");
    setDiscountInput(bill.data.discount > 0 ? String(bill.data.discount) : "");
    setDiscountEditType(bill.data.discountType === "fixed" ? "fixed" : "percentage");
    setActiveNav("products");
    if (bill.data.couponCode) {
      try {
        const sub = bill.data.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
        const r = await api.get<{ valid: boolean; discountAmount?: number; reason?: string }>(
          `/pos/coupons/validate/${encodeURIComponent(bill.data.couponCode)}?amount=${sub}`,
        );
        if (r.data.valid) {
          onCouponChange(bill.data.couponCode.toUpperCase(), r.data.discountAmount ?? 0);
        } else {
          setCoupon(null);
          patchPayState({ couponCode: "", couponDiscount: 0 });
          toast.error(r.data.reason ?? "Saved coupon no longer valid");
        }
      } catch {
        setCoupon(null);
        patchPayState({ couponCode: "", couponDiscount: 0 });
      }
    } else {
      patchPayState({ couponCode: "", couponDiscount: 0 });
    }
    toast.success("Bill restored");
  }, [items.length, activeHeldBillId, loadFromHeldBill, onCouponChange, setCoupon, patchPayState, products]);

  const handleDeleteHeldBill = React.useCallback(async (id: string) => {
    try {
      await api.delete(`/pos/hold/${id}`);
      if (activeHeldBillId === id) clearCart();
      await loadHeldBills();
      await loadProducts();
      toast.info("Held bill removed — stock released");
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Failed to delete held bill");
    }
  }, [activeHeldBillId, clearCart, loadHeldBills, loadProducts]);

  const loadOrders = React.useCallback(async () => {
    setOrdersLoading(true);
    try {
      const today = businessDay();
      const r = await api.get<{ data?: SaleRow[] }>(`/pos/sales?limit=50&date=${today}`);
      setOrders(parseApiList(r.data));
    } catch { toast.error("Failed to load sales"); } finally { setOrdersLoading(false); }
  }, []);

  React.useEffect(() => {
    setTouchMode(readPosTouchMode());
    setSoundAlerts(readPosSoundAlerts());
    setConfirmQtyPopup(readPosQtyPopup());
    setWaBillEnabled(readPosWaBillOffer());
    setCartWidth(readPosCartWidth());
  }, []);

  const applyCartWidth = React.useCallback((px: number) => {
    setCartWidth(writePosCartWidth(px));
  }, []);

  const onCartResizeStart = React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    cartResizeRef.current = { startX: e.clientX, startW: cartWidth };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }, [cartWidth]);

  const onCartResizeMove = React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = cartResizeRef.current;
    if (!drag) return;
    // Dragging left edge: move left → wider cart
    const next = drag.startW + (drag.startX - e.clientX);
    setCartWidth(Math.min(POS_CART_WIDTH_MAX, Math.max(POS_CART_WIDTH_MIN, next)));
  }, []);

  const onCartResizeEnd = React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!cartResizeRef.current) return;
    cartResizeRef.current = null;
    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* noop */ }
    setCartWidth((w) => writePosCartWidth(w));
  }, []);

  const setCheckoutTaxEnabled = React.useCallback((on: boolean) => {
    if (on) {
      const restored = readPosSavedTaxRate() || 10;
      writePosSavedTaxRate(restored);
      setTaxRate(restored);
      return;
    }
    if (taxRate > 0) writePosSavedTaxRate(taxRate);
    setTaxRate(0);
  }, [setTaxRate, taxRate]);

  const setCheckoutWaBillEnabled = React.useCallback((on: boolean) => {
    setWaBillEnabled(on);
    writePosWaBillOffer(on);
  }, []);

  React.useEffect(() => {
    if (!posOpen) return;
    const allow = Boolean(posTenantSettings.allowNegativeStock);
    writePosAllowNegativeStock(allow);
    setAllowNegativeStock(allow);
    setReloadEnabled(posTenantSettings.reloadEnabled !== false);
  }, [posOpen, posTenantSettings.allowNegativeStock, posTenantSettings.reloadEnabled, setAllowNegativeStock]);

  React.useEffect(() => {
    if (!posOpen) return;
    api.get<{ id: string; firstName: string; lastName: string; commissionRate: number }[]>("/pos/helpers")
      .then((r) => setHelpers(Array.isArray(r.data) ? r.data : []))
      .catch(() => setHelpers([]));
  }, [posOpen]);

  const loadVouchers = React.useCallback(async () => {
    try {
      const r = await api.get<{ data: { id: string; code: string; balance: number; initialAmount: number; status: string }[] }>("/pos/gift-vouchers?limit=30");
      setVouchers(parseApiList(r.data));
    } catch { /* ignore */ }
  }, []);

  React.useEffect(() => { if (activeNav === "vouchers" && posOpen) loadVouchers(); }, [activeNav, posOpen, loadVouchers]);

  React.useEffect(() => { if (posOpen && shiftReady) { loadHeldBills(); loadTodayStats(); } }, [posOpen, shiftReady, loadHeldBills, loadTodayStats]);
  React.useEffect(() => {
    if (!posOpen || !shiftReady) return;
    const t = setInterval(loadTodayStats, 30_000);
    return () => clearInterval(t);
  }, [posOpen, shiftReady, loadTodayStats]);
  React.useEffect(() => { if (activeNav === "orders" && posOpen) loadOrders(); }, [activeNav, posOpen, loadOrders]);
  React.useEffect(() => {
    if (!posOpen) return;
    let cancelled = false;
    (async () => {
      const cached = posCashierStorage.getCashier();
      if (cached) setActiveCashier(cached);
      try {
        const r = await api.get<{ hasPin: boolean }>("/pos/pin/status");
        if (cancelled) return;
        setHasServerPin(!!r.data?.hasPin);
        // Lock when opening POS if anyone might switch via PIN (current user has PIN)
        // or legacy localStorage PIN exists
        const legacy = typeof window !== "undefined" && !!localStorage.getItem("pos_pin");
        if (r.data?.hasPin || legacy) {
          // A cashier still signed in from the last time the POS was open (closed / page reloaded mid-bill) is
          // signed out before locking, and their unfinished bill is held under their name so the next cashier
          // never charges it as their own. If holding fails the lock still happens (the error is shown).
          if (posCashierStorage.getToken()) {
            if (lockCashierRef.current) await lockCashierRef.current("close");
            if (posCashierStorage.getToken()) await api.post("/pos/pin/lock", { reason: "close" }).catch(() => undefined);
          }
          posCashierStorage.clear();
          setActiveCashier(null);
          setPinLocked(true);
          setPinEntry("");
          setPinError(false);
        } else {
          setPinLocked(false);
        }
      } catch {
        const legacy = typeof window !== "undefined" && !!localStorage.getItem("pos_pin");
        if (legacy) {
          posCashierStorage.clear();
          setActiveCashier(null);
          setPinLocked(true);
          setPinEntry("");
          setPinError(false);
        } else setPinLocked(false);
      }
    })();
    return () => { cancelled = true; };
  }, [posOpen]);

  React.useEffect(() => { if (activeNav !== "returns") { setReturnStep("search"); setReturnQuery(""); setReturnSearchRes([]); setReturnSale(null); setReturnItems(new Map()); setReturnReason(""); setReturnNotes(""); setReturnRestock(true); setReturnResult(null); setReturnType("RETURN"); setExchangeItems(new Map()); setExchangeSearch(""); } }, [activeNav]);
  React.useEffect(() => { if (activeNav !== "warranty") setWarrantySaleId(null); }, [activeNav]);

  const fetchPosCustomers = React.useCallback(async (search: string, limit: number) => {
    const q = search.trim();
    const url = `/pos/customers?limit=${limit}${q ? `&search=${encodeURIComponent(q)}` : ""}`;
    const r = await api.get<ApiCustomerRow[] | { data: ApiCustomerRow[] }>(url);
    return extractCustomerRows<ApiCustomerRow>(r.data).map(mapApiCustomer);
  }, []);

  React.useEffect(() => {
    if (!cartCustomerOpen) return;
    const onDoc = (e: MouseEvent) => {
      const el = cartCustomerDropdownRef.current;
      const target = e.target as Node;
      // Register modal is portaled outside the dropdown — ignore clicks there
      if ((target as Element)?.closest?.("[data-pos-register-customer-modal]")) return;
      if (el && !el.contains(target)) {
        setCartCustomerOpen(false);
        setCustomerSearch("");
        setCustomers([]);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [cartCustomerOpen]);

  React.useEffect(() => {
    if (!posOpen || !cartCustomerOpen) return;
    const t = setTimeout(async () => {
      setCustomerLoading(true);
      try {
        setCustomers(await fetchPosCustomers(customerSearch, 12));
      } catch (e: unknown) {
        toast.error((e as Error).message ?? "Customer search failed");
      } finally {
        setCustomerLoading(false);
      }
    }, customerSearch.trim() ? 300 : 0);
    return () => clearTimeout(t);
  }, [customerSearch, cartCustomerOpen, posOpen, fetchPosCustomers]);

  React.useEffect(() => {
    if (activeNav === "customers") {
      setCartCustomerOpen(false);
      setCustomerSearch("");
      setCustomers([]);
    }
  }, [activeNav]);

  React.useEffect(() => {
    if (!posOpen || activeNav !== "customers") return;
    const t = setTimeout(async () => {
      setInlineCustLoading(true);
      try {
        setInlineCustomers(await fetchPosCustomers(inlineCustomerSearch, 20));
      } catch (e: unknown) {
        toast.error((e as Error).message ?? "Customer search failed");
      } finally {
        setInlineCustLoading(false);
      }
    }, inlineCustomerSearch.trim() ? 300 : 0);
    return () => clearTimeout(t);
  }, [inlineCustomerSearch, activeNav, posOpen, fetchPosCustomers]);

  const productGroups = React.useMemo(() => {
    const m = new Map<string, ProductItem[]>();
    for (const p of products) {
      const arr = m.get(p.productName);
      if (arr) arr.push(p);
      else m.set(p.productName, [p]);
    }
    return m;
  }, [products]);
  const getVariants = React.useCallback((n:string)=>productGroups.get(n)||[], [productGroups]);
  /** O(1) barcode / SKU lookup for supermarket-scale catalogs */
  const barcodeIndex = React.useMemo(() => {
    const m = new Map<string, ProductItem[]>();
    const add = (key: string | undefined, p: ProductItem) => {
      const k = key?.trim().toLowerCase();
      if (!k) return;
      const arr = m.get(k);
      if (arr) arr.push(p);
      else m.set(k, [p]);
    };
    for (const p of products) {
      add(p.barcode, p);
      add(p.sku, p);
    }
    return m;
  }, [products]);
  const lookupLocalBarcode = React.useCallback((code: string): ProductItem[] => {
    const matches = new Map<string, ProductItem>();
    for (const key of barcodeLookupCandidates(code)) {
      const rows = barcodeIndex.get(key.toLowerCase());
      if (!rows) continue;
      for (const p of rows) matches.set(p.variantId, p);
    }
    return [...matches.values()];
  }, [barcodeIndex]);
  const totalAmt = React.useMemo(
    () => calcPosAmountDue(
      items.map((i) => ({
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        discountAmount: i.discountAmount,
        discountType: i.discountType,
        taxRate: i.taxRate,
      })),
      {
        manualDiscount: discount,
        manualDiscountType: discountType,
        couponDiscount: payState.couponDiscount,
        tierDiscount: calcTierDiscount(subtotal(), customer?.membershipTier),
        loyaltyPoints: loyaltyPointsToRedeem,
        posTaxRate: taxRate,
      },
    ),
    [items, discount, discountType, payState.couponDiscount, customer?.membershipTier, loyaltyPointsToRedeem, subtotal, taxRate],
  );
  const productImages = React.useMemo(
    () => new Map(products.map((p) => [p.variantId, p.imageUrl])),
    [products],
  );
  const bankDisplay = React.useMemo<CustomerDisplayBankPayment | null>(() => {
    if (activePayment !== "BANK_TRANSFER" || !payBankAccountId) return null;
    const bank = bankAccounts.find((account) => account.id === payBankAccountId);
    if (!bank) return { status: "unavailable", bankAccountId: payBankAccountId, amount: totalAmt };
    return {
      status: "ready",
      bankAccountId: bank.id,
      amount: totalAmt,
      bankName: bank.bankName,
      accountNumber: bank.accountNumber,
      accountHolderName: bank.accountHolderName,
      branchName: bank.branchName,
      branchCode: bank.branchCode,
    };
  }, [activePayment, bankAccounts, payBankAccountId, totalAmt]);

  usePosCustomerDisplayPublisher({
    enabled: posOpen && !pinLocked && shiftReady,
    checkoutOpen,
    thankYouSale,
    items,
    customer,
    manualDiscount: discount,
    manualDiscountType: discountType,
    couponDiscount: payState.couponDiscount,
    loyaltyPoints: loyaltyPointsToRedeem,
    taxRate,
    currency: payState.currency,
    receiptSettings,
    productImages,
    lastAddedVariantId,
    activePayment,
    cashTenderedInput: numpad,
    totalAmount: totalAmt,
    reloadOpen: showReload,
    reloadPhone,
    qrPayment: activePayment === "QR" ? qrDisplay : null,
    bankPayment: bankDisplay,
  });

  const handleOpenCustomerDisplay = React.useCallback((event: React.MouseEvent) => {
    const result = openCustomerDisplayFromClick(event);
    if (result === "focused") {
      toast.success("Customer display focused");
    } else if (result === "opened") {
      toast.success("Customer display opened — drag to second monitor");
    } else {
      toast.success("Customer display opened in new tab — drag to second monitor");
    }
  }, []);
  const tierDiscountAmt = calcTierDiscount(subtotal(), customer?.membershipTier);
  const loyaltyDiscountAmt = loyaltyPointsToRedeem * 0.1;
  const cartDiscountAmt = discountAmount();
  const itemDiscountTotal = React.useMemo(
    () => items.reduce((sum, i) => sum + calcPosLineDiscount(i), 0),
    [items],
  );
  const totalSavings = itemDiscountTotal + cartDiscountAmt + tierDiscountAmt + payState.couponDiscount + loyaltyDiscountAmt;
  const amountBeforeLoyalty = React.useMemo(
    () => calcPosAmountDue(
      items.map((i) => ({
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        discountAmount: i.discountAmount,
        discountType: i.discountType,
        taxRate: i.taxRate,
      })),
      {
        manualDiscount: discount,
        manualDiscountType: discountType,
        couponDiscount: payState.couponDiscount,
        tierDiscount: tierDiscountAmt,
        loyaltyPoints: 0,
        posTaxRate: taxRate,
      },
    ),
    [items, discount, discountType, payState.couponDiscount, tierDiscountAmt, taxRate],
  );
  const changeAmt = numpad ? Math.max(0, parseFloat(numpad) - totalAmt) : 0;
  // Quick cash keys: Exact, then the next notes above the bill (Ctrl+1–4).
  const quickCashAmounts = React.useMemo(() => cashTenderSuggestions(totalAmt), [totalAmt]);
  // QR fee shown before the cashier confirms (the API works it out again and refuses the sale if it differs).
  const qrFeeSettings = React.useMemo(() => qrFeeSettingsOf(posTenantSettings), [posTenantSettings]);
  const qrBillAmount = (() => {
    if (payState.allowPartial) {
      const n = parseFloat(partialPayAmount);
      if (n > 0 && n + 0.01 < totalAmt) return n;
    }
    return totalAmt;
  })();
  const qrSplitFee = payState.splitMode
    ? totalQrFee(payState.paymentLines.filter((l) => l.method === "QR").map((l) => parseFloat(l.amount) || 0), qrFeeSettings)
    : null;
  const popularItems = React.useMemo(() => {
    const freq = new Map<string, number>();
    for (const s of recentScans) freq.set(s.variantId, (freq.get(s.variantId) ?? 0) + 2);
    for (const id of liked) freq.set(id, (freq.get(id) ?? 0) + 3);
    const scored = [...products].map((p) => ({ p, score: freq.get(p.variantId) ?? 0 }));
    scored.sort((a, b) => b.score - a.score || a.p.productName.localeCompare(b.p.productName));
    const top = scored.filter((s) => s.score > 0).slice(0, 5).map((s) => s.p);
    if (top.length >= 5) return top;
    const seen = new Set(top.map((p) => p.variantId));
    for (const p of products) {
      if (seen.has(p.variantId)) continue;
      top.push(p);
      if (top.length >= 5) break;
    }
    return top;
  }, [products, recentScans, liked]);
  /** Current page only (~20) — server already filtered by search/category */
  const filteredProducts = products;
  const productCards = React.useMemo((): PosProductsPanelCard[] => {
    const sellPrices = (v: ProductItem) => {
      const fromPo = (v.purchasePrices ?? [])
        .map((p) => Number(p.sellingPrice))
        .filter((n) => Number.isFinite(n) && n > 0);
      return fromPo.length ? fromPo : [v.unitPrice];
    };
    const map = new Map<string, PosProductsPanelCard>();
    for (const p of filteredProducts) {
      const key = p.productId || p.productName;
      if (map.has(key)) continue;
      const variants = productGroups.get(p.productName) || [p];
      const list = variants.length ? variants : [p];
      const prices = list.flatMap(sellPrices);
      map.set(key, {
        rep: p,
        variants: list,
        totalStock: list.reduce((s, v) => s + v.stock, 0),
        minPrice: Math.min(...prices),
        maxPrice: Math.max(...prices),
      });
    }
    return Array.from(map.values());
  }, [filteredProducts, productGroups]);

  const catalogTotalCount = productTotal;
  const filteredTotalCount = productTotal;

  const openAddPopup = React.useCallback((p: ProductItem, matchList?: ProductItem[]) => {
    const variants = matchList && matchList.length > 0
      ? matchList
      : (() => {
          const siblings = getVariants(p.productName);
          return siblings.length > 0 ? siblings : [p];
        })();
    const list = variants.length > 0 ? variants : [p];
    const selected = list.find((v) => v.variantId === p.variantId) ?? list.find((v) => v.stock > 0) ?? list[0];
    if (!selected) {
      toast.error(`${p.productName} — Not found`);
      playPosSound("scan_fail", soundAlerts);
      return;
    }
    if (!allowNegativeStock && list.every((v) => v.stock <= 0)) {
      toast.error(`${p.productName} — Out of stock`);
      playPosSound("scan_fail", soundAlerts);
      return;
    }
    const title = list.length > 1 && new Set(list.map((v) => v.productName)).size > 1
      ? `Select item (${list.length})`
      : selected.productName;
    setAddPopup({ productName: title, selected, variants: list });
  }, [getVariants, soundAlerts, allowNegativeStock]);

  const commitAddProduct = React.useCallback((p: ProductItem, qty = 1, opts?: {
    keepSearchFocus?: boolean;
    unitPrice?: number;
    scaleBarcodes?: string[];
  }) => {
    if (!allowNegativeStock && p.stock <= 0) {
      toast.error(`${p.productName} (${p.variantName}) — Out of stock`);
      playPosSound("scan_fail", soundAlerts);
      return;
    }
    const weighted = isPosWeightedProduct(p);
    const listPrice = posListPrice(p);
    const finalPrice = opts?.unitPrice ?? p.unitPrice;
    const minQty = weighted ? 0.001 : 1;
    const qtyClamped = allowNegativeStock
      ? Math.max(minQty, qty)
      : Math.min(Math.max(minQty, qty), Math.max(minQty, p.stock));
    const priceCut = listPrice - finalPrice;
    const hasPriceDiscount = !opts?.scaleBarcodes?.length && priceCut > 0.001;
    const lineTax = taxRate;
    addItem({
      variantId: p.variantId, productName: p.productName, variantName: p.variantName, sku: p.sku,
      unitPrice: hasPriceDiscount ? listPrice : finalPrice,
      mrp: p.mrp && p.mrp > 0 ? Math.max(p.mrp, listPrice) : listPrice,
      quantity: qtyClamped, stock: Math.max(p.stock, allowNegativeStock ? qtyClamped : p.stock),
      discountAmount: hasPriceDiscount ? priceCut * qtyClamped : 0,
      discountType: hasPriceDiscount ? "fixed" : "percentage",
      taxRate: lineTax,
      image: p.imageUrl,
      productKind: p.productKind,
      unit: p.unit,
      allowDecimalSelling: weighted || !!p.allowDecimalSelling,
      scaleBarcodes: opts?.scaleBarcodes,
    });
    setLastAddedVariantId(p.variantId);
    setRecentScans((prev) => [{
      id: Date.now().toString(),
      variantId: p.variantId,
      name: p.productName,
      variant: variantDisplayLabel(p, profile),
      price: finalPrice,
      qty: qtyClamped,
      time: new Date(),
    }, ...prev].slice(0, 8));
    playPosSound("scan_ok", soundAlerts);
    const qtyLabel = weighted ? formatPosWeightQty(qtyClamped, p) : `×${qtyClamped}`;
    if (hasPriceDiscount) {
      toast.success(`Price discount LKR ${formatNumber(priceCut * qtyClamped)} applied`, { duration: 900 });
    } else {
      toast.success(`${p.productName} · ${variantDisplayLabel(p, profile)} ${qtyLabel}`, { duration: 700 });
    }
    if (opts?.keepSearchFocus !== false) {
      requestAnimationFrame(() => {
        searchRef.current?.focus();
      });
    }
  }, [addItem, profile, taxRate, soundAlerts, allowNegativeStock]);

  const handleAddProduct = React.useCallback((p: PosProductsPanelProduct) => {
    const product = p as ProductItem;
    // Keyboard / recent-scan add: skip popup unless setting ON, weighted, or multi PO prices
    if (confirmQtyPopup || needsPosWeightPopup(product) || hasMultiPurchasePrices(product)) {
      openAddPopup(product);
      return;
    }
    commitAddProduct(product, 1, { keepSearchFocus: true });
  }, [openAddPopup, commitAddProduct, confirmQtyPopup]);

  const scanAndAddProduct = React.useCallback(async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    const scaleScan = /^2\d{12}$/.test(trimmed);

    type BarcodeLookup = ProductItem & {
      requiresVariantPick?: boolean;
      variants?: ProductItem[];
    };

    const finishScan = (pick: ProductItem, matches?: ProductItem[]) => {
      setSelectedProductName(null);
      setSearch("");
      setLastScanAt(new Date());
      setScanFlash(true);
      setTimeout(() => setScanFlash(false), 500);

      if (
        pick.isScaleBarcode
        && pick.scaleBarcode
        && Number.isFinite(pick.scaleQty)
        && (pick.scaleQty ?? 0) >= 0.001
        && isPosWeightedProduct(pick)
      ) {
        if (!allowNegativeStock && pick.stock < pick.scaleQty!) {
          toast.error(`${pick.productName} (${pick.variantName}) — Insufficient stock`);
          playPosSound("scan_fail", soundAlerts);
          return;
        }
        commitAddProduct(pick, pick.scaleQty!, {
          keepSearchFocus: true,
          scaleBarcodes: [pick.scaleBarcode],
        });
        return;
      }

      // Weight (kg/g) always needs gram entry. Qty popup when setting ON or multi PO prices.
      // Multi-variant / shared-barcode: auto-pick best match → cart (no slow popup) unless prices differ.
      if (needsPosWeightPopup(pick) || confirmQtyPopup || hasMultiPurchasePrices(pick)) {
        openAddPopup(pick, matches);
        playPosSound("scan_ok", soundAlerts);
        return;
      }

      let chosen = pick;
      if (matches && matches.length > 1) {
        const codeLower = trimmed.toLowerCase();
        const exactSku = matches.find((p) => p.sku.toLowerCase() === codeLower);
        const exactBarcode = matches.find((p) => (p.barcode ?? "").toLowerCase() === codeLower);
        chosen =
          exactSku
          ?? exactBarcode
          ?? matches.find((p) => p.stock > 0)
          ?? matches[0]
          ?? pick;
      }
      commitAddProduct(chosen, 1, { keepSearchFocus: true });
    };

    // Fast path: resolve from local barcode index (O(1)) before waiting on the API
    const localMatches = scaleScan ? [] : lookupLocalBarcode(trimmed);
    if (localMatches.length > 1) {
      const pick = localMatches.find((p) => p.stock > 0) ?? localMatches[0];
      finishScan(pick, localMatches);
      return;
    }
    if (localMatches.length === 1) {
      let found = localMatches[0];
      const siblings = getVariants(found.productName);
      if (siblings.length > 1) {
        const codeLower = trimmed.toLowerCase();
        const exactSku = siblings.find((p) => p.sku.toLowerCase() === codeLower);
        const exactBarcode = siblings.find((p) => p.barcode?.toLowerCase() === codeLower);
        if (!exactSku && !exactBarcode) {
          finishScan(found, siblings);
          return;
        }
        found = exactSku ?? exactBarcode ?? found;
      }
      finishScan(found);
      // Refresh live stock in background (do not block scan)
      void (async () => {
        for (const key of barcodeLookupCandidates(trimmed)) {
          try {
            const r = await api.get<BarcodeLookup>(`/pos/barcode/${encodeURIComponent(key)}`);
            const fromApi = r.data;
            if (fromApi?.variantId) {
              setProducts((prev) =>
                prev.map((p) => (p.variantId === fromApi.variantId ? { ...p, stock: fromApi.stock } : p)),
              );
            }
            break;
          } catch {
            /* try next */
          }
        }
      })();
      return;
    }

    let found: BarcodeLookup | undefined;
    for (const key of barcodeLookupCandidates(trimmed)) {
      try {
        const r = await api.get<BarcodeLookup>(`/pos/barcode/${encodeURIComponent(key)}`);
        const fromApi = r.data;
        const apiVariants = Array.isArray(fromApi.variants) ? (fromApi.variants as ProductItem[]) : [];
        if (fromApi.requiresVariantPick || apiVariants.length > 1) {
          const matches = apiVariants.length > 0 ? apiVariants : [fromApi as ProductItem];
          const pick = matches.find((v) => v.stock > 0) ?? matches[0];
          finishScan(pick, matches);
          return;
        }
        const cached = products.find((p) => p.variantId === fromApi.variantId);
        found = cached ? { ...cached, ...fromApi, stock: fromApi.stock } : fromApi;
        setProducts((prev) =>
          prev.map((p) => (p.variantId === fromApi.variantId ? { ...p, stock: fromApi.stock } : p)),
        );
        break;
      } catch {
        /* try next candidate key */
      }
    }

    if (!found && !scaleScan) {
      found = lookupLocalBarcode(trimmed)[0] ?? findProductByBarcodeCode(trimmed, products);
      if (found) {
        const siblings = getVariants(found.productName);
        if (siblings.length > 1) {
          const codeLower = trimmed.toLowerCase();
          const exactSku = siblings.find((p) => p.sku.toLowerCase() === codeLower);
          const exactBarcode = siblings.find((p) => p.barcode?.toLowerCase() === codeLower);
          if (!exactSku && !exactBarcode) {
            finishScan(found, siblings);
            return;
          }
          found = exactSku ?? exactBarcode ?? found;
        }
      }
    }

    if (!found) {
      playPosSound("scan_fail", soundAlerts);
      toast.error(`Barcode/SKU not found: ${trimmed}`);
      setSearch("");
      requestAnimationFrame(() => searchRef.current?.focus());
      return;
    }
    finishScan(found);
  }, [products, openAddPopup, commitAddProduct, soundAlerts, getVariants, confirmQtyPopup, lookupLocalBarcode]);

  const handleCardClick = React.useCallback((p: PosProductsPanelProduct) => {
    openAddPopup(p as ProductItem);
  }, [openAddPopup]);

  const handleSearchEnter = React.useCallback(() => {
    const q = search.trim();
    if (!q) return;
    // Always treat Enter in search as barcode/SKU scan when possible — never open the slow qty popup via card click.
    const barcodeLike =
      isLikelyBarcodeScan(q) ||
      matchesCachedBarcode(q, products) ||
      !!findProductByBarcodeCode(q, products);
    if (barcodeLike || productCards.length === 0) {
      setSearch("");
      requestAnimationFrame(() => searchRef.current?.focus());
      void scanAndAddProduct(q);
      return;
    }
    // Name search with one clear match → still scan-add (instant cart), not qty popup
    if (productCards.length === 1) {
      const only = productCards[0].rep;
      setSearch("");
      requestAnimationFrame(() => searchRef.current?.focus());
      // Prefer barcode path if the typed text looks like an id; else add the focused card directly
      if (isLikelyBarcodeScan(q) || matchesCachedBarcode(q, products)) {
        void scanAndAddProduct(q);
      } else if (confirmQtyPopup || hasMultiPurchasePrices(only)) {
        handleCardClick(only);
      } else {
        commitAddProduct(only, 1, { keepSearchFocus: true });
      }
      return;
    }
    const idx = focusedProductIdx >= 0 && focusedProductIdx < productCards.length
      ? focusedProductIdx
      : 0;
    if (confirmQtyPopup || hasMultiPurchasePrices(productCards[idx].rep)) {
      handleCardClick(productCards[idx].rep);
    } else {
      commitAddProduct(productCards[idx].rep, 1, { keepSearchFocus: true });
    }
    setSearch("");
    requestAnimationFrame(() => searchRef.current?.focus());
  }, [search, products, productCards, focusedProductIdx, scanAndAddProduct, handleCardClick, confirmQtyPopup, commitAddProduct]);

  const handleNumpad = React.useCallback((k: string) => {
    setNumpad((prev) => {
      let next = prev;
      if (k === "DEL") next = prev.slice(0, -1);
      else if (k === "." && prev.includes(".")) next = prev;
      else next = prev + k;
      setPartialPayAmount(next);
      return next;
    });
  }, []);

  const handlePinEntry = React.useCallback(async (digit: string) => {
    if (pinBusy) return;
    // Never let PIN digits accumulate in the barcode/search box
    setSearch("");
    if (digit === "DEL") { setPinEntry(p => p.slice(0, -1)); setPinError(false); return; }
    const next = pinEntry + digit;
    if (next.length > 4) return;
    setPinEntry(next);
    if (next.length !== 4) return;

    setPinBusy(true);
    try {
      const res = await api.post<{
        unlockToken: string;
        cashier: PosActiveCashier;
        shiftReady?: boolean;
      }>("/pos/pin/unlock", { pin: next });
      const data = res.data;
      posCashierStorage.set(data.unlockToken, data.cashier);
      setActiveCashier(data.cashier);
      setSearch("");
      setPinLocked(false);
      setPinEntry("");
      setPinError(false);
      setShiftReady(false);
      toast.success(`Cashier: ${data.cashier.name}`);
      void loadTodayStats();
    } catch (e: unknown) {
      setPinError(true);
      setPinEntry("");
      setSearch("");
      toast.error((e as Error).message || "Incorrect PIN");
    } finally {
      setPinBusy(false);
    }
  }, [pinEntry, pinBusy, loadTodayStats]);

  /**
   * Lock the till for the next cashier (switch, idle lock). Standard till rules:
   * - the current bill is parked as a held bill under ITS cashier before the token is cleared, so the next
   *   cashier never inherits (or rings up) someone else's cart; if parking fails nothing is locked;
   * - the sign-out is recorded on the server (who was at the till until when);
   * - the unlock token is cleared so the API stops attributing sales to the previous cashier.
   */
  const lockingRef = React.useRef(false);
  const lockCashier = React.useCallback(async (reasonArg?: unknown) => {
    if (lockingRef.current) return;
    const reason = reasonArg === "idle" || reasonArg === "close" ? reasonArg : "switch";
    lockingRef.current = true;
    try {
      if (items.length > 0) {
        try {
          if (activeHeldBillId) await api.delete(`/pos/hold/${activeHeldBillId}`);
          const who = activeCashier?.name ?? posCashierStorage.getCashier()?.name ?? user?.name ?? "cashier";
          await api.post("/pos/hold", {
            label: `${who} · ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
            data: getHoldPayload(),
          });
          clearCart();
          setCartNotes("");
          setDiscountInput("");
          setDiscountEditType("percentage");
          toast.info("Current bill held — the cashier can restore it after signing in again");
        } catch (e: unknown) {
          toast.error(`Could not hold the current bill, so the till was not locked: ${(e as Error).message ?? "error"}`);
          return;
        }
      }
      // Sign-out record for the cashier still signed in (best effort: never keeps the till unlocked).
      if (posCashierStorage.getToken()) {
        await api.post("/pos/pin/lock", { reason }).catch(() => undefined);
      }
      posCashierStorage.clear();
      setActiveCashier(null);
      setSearch("");
      setPinLocked(true);
      setPinEntry("");
      setPinError(false);
      searchRef.current?.blur();
      void loadHeldBills();
    } finally {
      lockingRef.current = false;
    }
  }, [items.length, activeHeldBillId, activeCashier?.name, user?.name, getHoldPayload, clearCart, loadHeldBills]);

  lockCashierRef.current = lockCashier;

  // The server refused the unlock token (that cashier was signed out): ask for a PIN again.
  React.useEffect(() => {
    const onSignedOut = () => {
      setActiveCashier(null);
      if (hasServerPin) {
        setPinLocked(true);
        setPinEntry("");
        setPinError(false);
      }
      toast.warning("The cashier was signed out. Unlock the register with your PIN.");
    };
    window.addEventListener("pos-cashier-signed-out", onSignedOut);
    return () => window.removeEventListener("pos-cashier-signed-out", onSignedOut);
  }, [hasServerPin]);

  // Idle auto-lock (shop setting autoLockMinutes, default 10, 0 = off): only for PIN tills, only with an
  // empty cart (a cashier mid-sale is never locked out), never during checkout.
  const autoLockMinutes = typeof posTenantSettings.autoLockMinutes === "number" ? posTenantSettings.autoLockMinutes : 10;
  React.useEffect(() => {
    if (!posOpen || pinLocked || !hasServerPin || !activeCashier || autoLockMinutes <= 0) return;
    if (items.length > 0 || checkoutLoading) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const arm = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void lockCashier("idle"); }, autoLockMinutes * 60_000);
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    events.forEach((ev) => window.addEventListener(ev, arm, { passive: true }));
    arm();
    return () => {
      if (timer) clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, arm));
    };
  }, [posOpen, pinLocked, hasServerPin, activeCashier, autoLockMinutes, items.length, checkoutLoading, lockCashier]);



  const handleCashClosed = React.useCallback((result: { needsApproval?: boolean; variance?: number }) => {
    setShowCashClose(false);
    setShiftReady(false);
    if (result.needsApproval) {
      toast.info("Manager must approve variance before you can start a new shift");
    }
  }, []);

  const handleDayEnd = React.useCallback(async()=>{
    if(dayEndLoading)return;
    setDayEndLoading(true);
    try{
      const r = await api.post<NonNullable<typeof dayEndSummary>>("/pos/day-end", {});
      setDayEndSummary(r.data);
      setShowDayEnd(true);
      toast.success("Day closed successfully");
    }catch(e:unknown){toast.error((e as Error).message??"Day end failed");}
    finally{setDayEndLoading(false);}
  },[dayEndLoading]);

  const toggleFullscreen = React.useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      toast.error("Fullscreen not available on this device");
    }
  }, []);

  React.useEffect(() => {
    const sync = () => setIsFullscreen(!!document.fullscreenElement);
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  React.useEffect(() => {
    if (!posOpen && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  }, [posOpen]);

  const buildReceiptHtml = React.useCallback((r: SaleReceipt): string => {
    const s: ReceiptSettings = receiptSettings;
    const pw = s.paperWidth === "58mm" ? "58mm" : "80mm";
    const now = new Date();
    const dateStr = `${now.toLocaleDateString()} ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    const rows = r.items.map((i) => {
      const listUnit = i.listUnit ?? (i.qty > 0 ? i.price / i.qty : 0);
      const disc = i.discount ?? 0;
      const discRow = disc > 0
        ? `<div class="disc"><span>Discount</span><span>-${receiptMoney(disc)}</span></div>`
        : "";
      return `<div class="item"><div class="iname">${i.name}</div><div class="irow"><span class="q">${i.qty} × ${receiptMoney(listUnit)}</span><span class="a">${receiptMoney(i.price)}</span></div>${discRow}</div>`;
    }).join("");
    const logoHtml = s.logoUrl
      ? `<img class="logo" src="${resolvePublicAssetUrl(s.logoUrl)}" alt=""/>`
      : "";
    const addr = [s.address1, s.address2].filter(Boolean).map((a) => `<div class="info">${a}</div>`).join("");
    const contactHtml = [s.phone, s.email, s.website].filter(Boolean).map((t) => `<div class="info">${t}</div>`).join("");
    const headerMsg = s.headerText ? `<div class="info" style="font-style:italic;margin-top:4px">${s.headerText}</div>` : "";
    const cashierHtml = s.showCashier
      ? `<div class="row"><span>Cashier</span><span>${activeCashier?.name ?? user?.name ?? "Admin"}</span></div>`
      : "";
    const customerHtml = s.showCustomer && r.customerName
      ? `<div class="row"><span>Customer</span><span>${r.customerName}</span></div>`
      : "";
    const discountHtml = r.discount > 0
      ? `<div class="row"><span>Discount</span><span>-${receiptMoney(r.discount)}</span></div>`
      : "";
    const taxHtml = s.showTax && r.tax > 0
      ? `<div class="row"><span>Tax</span><span>${receiptMoney(r.tax)}</span></div>`
      : "";
    const savingsAmt = r.savings ?? 0;
    const savingsHtml = savingsAmt > 0
      ? `<div class="save"><span>You saved</span><span>${receiptMoney(savingsAmt)}</span></div>`
      : "";
    const cashHtml = r.cashTendered
      ? `<div class="row"><span>Cash tendered</span><span>${receiptMoney(r.cashTendered)}</span></div><div class="row"><span>Change</span><span><b>${receiptMoney(r.changeDue)}</b></span></div>`
      : "";
    const barcodeHtml = receiptInvoiceBarcodeHtml(r.invoiceNumber, pw === "58mm" ? "58mm" : "80mm");
    const css = receiptThemeStyleBlock({
      paperWidth: pw,
      fontSize: s.fontSize,
      // Thermal receipts must always stay printer-friendly (black on white).
      theme: "light",
    });
    return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Receipt ${r.invoiceNumber}</title><style>${css}</style></head><body>
<div class="hdr">${logoHtml}<div class="shop">${s.shopName || APP_NAME}</div>${s.tagline ? `<div class="tag">${s.tagline}</div>` : ""}${addr}${contactHtml}${headerMsg}</div>
<div class="badge">Tax Invoice</div>${r.isCopy ? `<div class="badge">*** DUPLICATE COPY ***</div><div class="row"><span>Reprinted</span><span>${new Date().toLocaleString()}</span></div>` : ""}
<div class="meta">
  <div class="row"><span>Invoice</span><span><b>${r.invoiceNumber}</b></span></div>
  <div class="row"><span>Date</span><span>${dateStr}</span></div>
  ${cashierHtml}${customerHtml}
</div>
<hr class="dbl"/>
<div class="sec">Items</div>
${rows}
<hr class="d"/>
<div class="sums">
  <div class="row"><span>Subtotal</span><span>${receiptMoney(r.subtotal)}</span></div>
  ${discountHtml}${taxHtml}
  <div class="tot"><span>TOTAL</span><span>${receiptMoney(r.total)}</span></div>
  ${savingsHtml}
</div>
<hr class="d"/>
<div class="pay">
  <div class="row"><span>Payment</span><span><b>${r.paymentMethod}</b></span></div>
  ${cashHtml}
</div>
${barcodeHtml}
<div class="foot">${s.footerText || "Thank you for your purchase"}</div>
${receiptSoftwareCreditHtml()}
</body></html>`;
  }, [user, activeCashier, receiptSettings]);

  // Void: one request key per bill, so a retry after a timeout cannot refund twice (the API is idempotent on it).
  const voidKeysRef = React.useRef(new Map<string, string>());
  const [voidingId, setVoidingId] = React.useState<string | null>(null);
  const voidSale = React.useCallback(async (saleId: string, invoiceNumber: string) => {
    const reason = window.prompt(
      `Void bill ${invoiceNumber}?

Everything still on the bill is returned: stock goes back and the customer is refunded to the original payment method.

Reason (required):`,
    );
    if (reason === null) return;
    if (reason.trim().length < 5) { toast.error("Enter a void reason (at least 5 characters)"); return; }
    let key = voidKeysRef.current.get(saleId);
    if (!key) { key = newClientRequestId(); voidKeysRef.current.set(saleId, key); }
    setVoidingId(saleId);
    try {
      const res = await api.post<{ void: { returnNumber: string; refundAmount: number } }>(
        `/returns/sales/${saleId}/void`,
        { reason: reason.trim(), clientRequestId: key },
      );
      voidKeysRef.current.delete(saleId);
      const v = res.data.void;
      toast.success(`Bill ${invoiceNumber} voided (${v.returnNumber}). Refund LKR ${formatNumber(v.refundAmount)}.`);
      void loadOrders();
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Failed to void the bill", { duration: 6000 });
    } finally {
      setVoidingId(null);
    }
  }, [loadOrders]);

  const reprintSale = React.useCallback(async (saleId: string) => {
    setReprintingId(saleId);
    try {
      const r = await api.get<{
        invoiceNumber: string; total: number; changeDue: number; paymentMethod: string;
        subtotal: number; discountAmount: number; taxAmount: number; loyaltyDiscount?: number;
        customer?: SaleCustomer | null;
        items: { productName: string; variantName: string; quantity: number; unitPrice: number; total: number }[];
        payments?: { method: string }[];
      }>(`/pos/sales/${saleId}`);
      const s = r.data;
      const receipt: SaleReceipt = {
        invoiceNumber: s.invoiceNumber,
        total: s.total,
        changeDue: s.changeDue ?? 0,
        paymentMethod: s.payments?.map((p) => receiptPaymentLabel(p)).join(" + ") || s.paymentMethod,
        customerName: formatSaleCustomerName(s.customer),
        items: s.items.map((i) => ({
          name: receiptItemName(i.productName, i.variantName),
          qty: i.quantity,
          price: i.total,
        })),
        subtotal: s.subtotal,
        discount: (s.discountAmount ?? 0) + (s.loyaltyDiscount ?? 0),
        tax: s.taxAmount ?? 0,
        savings: (s.discountAmount ?? 0) + (s.loyaltyDiscount ?? 0),
        isCopy: true,
      };
      await executeReceiptPrint({
        html: buildReceiptHtml(receipt),
        printType: "SALE",
        invoiceNumber: s.invoiceNumber,
        settings: receiptSettings,
        title: `Reprint ${s.invoiceNumber}`,
      });
      // Reprints are recorded (who reprinted which bill, when); a failed record never blocks the print.
      void api.post(`/pos/sales/${saleId}/reprint`, {}).catch(() => undefined);
      toast.success(`Reprinted ${s.invoiceNumber} (duplicate copy)`);
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Reprint failed");
    } finally {
      setReprintingId(null);
    }
  }, [receiptSettings, buildReceiptHtml]);

  const openCustomerPopup = React.useCallback(() => {
    setShowHeldBills(false);
    setShowReload(false);
    setCartCustomerOpen(false);
    setCustomerSearch("");
    setCustomers([]);
    setShowNewCust(false);
    setFocusedCustomerIdx(0);
    setActiveNav("customers");
    setTimeout(() => inlineCustomerSearchRef.current?.focus(), 50);
  }, []);

  const openCartCustomerDropdown = React.useCallback(() => {
    setShowHeldBills(false);
    setShowReload(false);
    setCartShowNewCust(false);
    setFocusedCustomerIdx(0);
    setCartCustomerOpen(true);
    setTimeout(() => cartCustomerSearchRef.current?.focus(), 50);
  }, []);

  const openHeldBillsPopup = React.useCallback(() => {
    setActiveNav("products");
    setCartCustomerOpen(false);
    setShowReload(false);
    setShowQuickProduct(false);
    setShowDemoProduct(false);
    setShowHeldBills(true);
    void loadHeldBills();
  }, [loadHeldBills]);

  const openReloadPopup = React.useCallback(() => {
    setActiveNav("products");
    setCartCustomerOpen(false);
    setShowHeldBills(false);
    setShowQuickProduct(false);
    setShowDemoProduct(false);
    setReloadPhone((customer?.phone ?? "").replace(/\D/g, ""));
    setShowReload(true);
  }, [customer?.phone]);

  const openQuickProductPopup = React.useCallback(() => {
    setActiveNav("products");
    setCartCustomerOpen(false);
    setShowHeldBills(false);
    setShowReload(false);
    setShowDemoProduct(false);
    setShowQuickProduct(true);
  }, []);

  /** Can the acting operator (PIN-unlocked cashier, else the signed-in user) sell bill-only / Demo items? Mirrors the API rule. */
  const operatorCanSellBillOnly = React.useCallback(() => canSellBillOnlyItems({
    pinCashierRole: posCashierStorage.getToken() ? posCashierStorage.getCashier()?.role ?? null : null,
    pinCashierRoleTypes: posCashierStorage.getToken() ? posCashierStorage.getCashier()?.roleTypes ?? null : null,
    tokenRoles: rolesFromToken(tokenStorage.getAccess()),
    userRole: user?.role ?? null,
  }), [user?.role]);

  const openDemoProductPopup = React.useCallback(() => {
    setActiveNav("products");
    setCartCustomerOpen(false);
    setShowHeldBills(false);
    setShowReload(false);
    setShowQuickProduct(false);
    setShowDemoProduct(true);
  }, []);

  // Customer display → POS: phone typed on second screen
  React.useEffect(() => {
    if (!showReload) return;
    return subscribeCustomerDisplayInput((ev) => {
      if (ev.type === "reloadPhone") setReloadPhone(ev.phone.replace(/\D/g, ""));
    });
  }, [showReload]);

  const handleCheckout = React.useCallback(async (forceMethod?: string) => {
    if(!items.length||checkoutLoading||checkoutLatchRef.current.busy)return;
    if (pendingDiscountApproval) {
      toast.error("Waiting for manager discount approval — cannot checkout yet");
      return;
    }
    const payMethod = forceMethod ?? activePayment;
    if (forceMethod) setActivePayment(forceMethod);
    const tenderPad = numpad;
    // Cash: Cash Received must be typed — never auto-assume exact total
    if (payMethod === "CASH" && !payState.splitMode) {
      const raw = numpad.trim();
      const tendered = parseFloat(raw);
      if (!raw || !Number.isFinite(tendered) || tendered <= 0) {
        toast.error("Enter cash received amount");
        setActivePayment("CASH");
        setCheckoutOpen(true);
        return;
      }
    }
    const payments = buildCheckoutPayments(payState, payMethod, tenderPad, totalAmt, chequeNumber, partialPayAmount, cardLast4, payBankAccountId, payQrCodeId);
    let walletOverpay = 0;
    if (payMethod === "CUSTOMER_CREDIT" && !payState.splitMode) {
      if (!customer) { toast.error("Select a customer for Credit / Wallet payment"); return; }
      const availableWallet = Math.max(0, customer.walletBalance ?? 0);
      const availableCredit = Math.max(0, (customer.creditLimit ?? 0) - (customer.outstandingBalance ?? 0));
      // Keypad amount = paid now in cash; the rest of the bill goes to the customer's Credit / Wallet account.
      const cashNow = parseFloat(tenderPad);
      // More cash than the bill: the extra goes to the customer's wallet (sent as saveChangeAmount + overpayToWallet).
      walletOverpay = Number.isFinite(cashNow) && cashNow > totalAmt + 0.009 ? Math.round((cashNow - totalAmt) * 100) / 100 : 0;
      const paidNowCash = Number.isFinite(cashNow) && cashNow > 0 ? (walletOverpay > 0 ? cashNow : Math.min(cashNow, totalAmt)) : 0;
      const onAccount = Math.max(0, Math.round((totalAmt - paidNowCash) * 100) / 100);
      if (availableWallet + availableCredit + 0.01 < onAccount) {
        toast.error(`Insufficient Credit / Wallet funds. Wallet: LKR ${formatNumber(availableWallet)} · Credit available: LKR ${formatNumber(availableCredit)}`);
        return;
      }
      payments.length = 0;
      if (paidNowCash > 0) payments.push({ method: "CASH", amount: paidNowCash });
      if (onAccount > 0.009) payments.push({ method: "CUSTOMER_CREDIT", amount: onAccount });
    }
    if (payMethod === "CARD" && !payState.splitMode) {
      const last4 = cardLast4.trim();
      if (!isValidCardLast4(last4)) {
        toast.error("Enter the last 4 digits of the card");
        cardLast4Ref.current?.focus();
        return;
      }
      const paidNow = payments.reduce((s, p) => s + p.amount, 0);
      const amt = paidNow > 0 ? paidNow : totalAmt;
      payments.length = 0;
      payments.push({ method: "CARD", amount: amt, reference: last4, cardLast4: last4 });
    }
    if ((payMethod === "BANK_TRANSFER" || payMethod === "QR") && !payState.splitMode) {
      if (!payBankAccountId.trim()) {
        toast.error("Select the bank account that received the payment");
        return;
      }
      if (bankAccounts.length === 0) {
        toast.error("No bank accounts found — add one in Accounting → Banking first");
        return;
      }
      const paidNow = payments.reduce((s, p) => s + p.amount, 0);
      const amt = paidNow > 0 ? paidNow : totalAmt;
      payments.length = 0;
      payments.push({
        method: payMethod,
        amount: amt,
        bankAccountId: payBankAccountId.trim(),
        ...(payMethod === "QR" && payQrCodeId ? { qrCodeId: payQrCodeId } : {}),
      });
    }
    if (payMethod === "CHEQUE" && !payState.splitMode) {
      if (!chequeNumber.trim()) { toast.error("Enter cheque number"); return; }
      payments.length = 0;
      payments.push({ method: "CHEQUE", amount: totalAmt, reference: chequeNumber.trim() });
    }
    if (payState.splitMode) {
      const missingCheque = payments.some((p) => p.method === "CHEQUE" && !(p as { reference?: string }).reference);
      if (missingCheque) { toast.error("Enter cheque number on CHEQUE payment lines"); return; }
      const missingCard = payments.some((p) => {
        if (p.method !== "CARD") return false;
        return !isValidCardLast4((p as { reference?: string }).reference ?? "");
      });
      if (missingCard) { toast.error("Enter the last 4 card digits on every Card payment line"); return; }
      const missingBank = payments.some((p) =>
        (p.method === "BANK_TRANSFER" || p.method === "QR") &&
        !(p as { bankAccountId?: string }).bankAccountId,
      );
      if (missingBank) { toast.error("Select bank account on Bank / QR payment lines"); return; }
    }
    if (payMethod === "GIFT_VOUCHER" && !payState.splitMode) {
      if (!giftVoucherCode.trim()) { toast.error("Enter gift voucher code"); return; }
      try {
        const vr = await api.get<{ valid: boolean; reason?: string; maxApplicable?: number; balance?: number }>(
          `/pos/gift-vouchers/validate/${encodeURIComponent(giftVoucherCode.trim())}?amount=${totalAmt}`,
        );
        if (!vr.data?.valid) { toast.error(vr.data?.reason ?? "Invalid voucher"); return; }
        const applyAmt = Math.min(totalAmt, vr.data.maxApplicable ?? vr.data.balance ?? 0);
        payments.length = 0;
        payments.push({ method: "GIFT_VOUCHER", amount: applyAmt, reference: giftVoucherCode.trim().toUpperCase() });
        if (applyAmt + 0.01 < totalAmt) {
          toast.error(`Voucher covers LKR ${applyAmt.toFixed(2)} — use split pay for the remainder`);
          return;
        }
      } catch (e: unknown) {
        toast.error((e as Error).message ?? "Voucher validation failed");
        return;
      }
    }
    if (!payState.splitMode && !payState.allowPartial) {
      if (payMethod === "CASH" && tenderPad && parseFloat(tenderPad) < totalAmt) {
        toast.error("Cash tendered less than total — enable Partial pay for credit customers");
        return;
      }
      const paid = payments.reduce((s, p) => s + p.amount, 0);
      if (paid + 0.01 < totalAmt && payMethod !== "CASH") {
        toast.error("Payment amount is less than total");
        return;
      }
    }
    if (payments.length === 0 || payments.every((p) => p.amount <= 0)) {
      toast.error("Enter payment amount");
      return;
    }
    const paidCheck = payments.reduce((s, p) => s + p.amount, 0);
    const explicitCredit = payments
      .filter((p) => p.method === "CUSTOMER_CREDIT")
      .reduce((s, p) => s + p.amount, 0);
    const isPartialBill = paidCheck + 0.01 < totalAmt;
    if ((payState.allowPartial || isPartialBill) && isPartialBill) {
      if (!payments.some((payment) => payment.method === "CUSTOMER_CREDIT")) {
        toast.error("Cash, card, bank, QR, and cheque cannot create customer credit or wallet balance. Select Customer Credit for the unpaid amount.");
        return;
      }
      if (!customer?.id) {
        toast.error("Select a customer — unpaid balance goes on credit account");
        return;
      }
      if ((customer.creditLimit ?? 0) <= 0) {
        toast.error("Customer has no credit limit — set a limit or collect full payment");
        return;
      }
    }
    if (cartHasBillOnlyItems(items) && !operatorCanSellBillOnly()) { toast.error(BILL_ONLY_MANAGER_MESSAGE, { duration: 6000 }); return; }
    // Shop discount policy: a manual (line or bill) discount needs a reason. Asked once per bill, sent with the sale.
    let discountReason: string | undefined;
    const hasManualDiscount = discount > 0 || items.some((i) => (i.discountAmount ?? 0) > 0);
    if (hasManualDiscount && posTenantSettings.discountPolicy?.enabled && posTenantSettings.discountPolicy.reasonRequired) {
      const entered = window.prompt("Reason for the discount (required by shop policy):");
      if (!entered?.trim()) { toast.error("Enter a reason for the discount"); return; }
      discountReason = entered.trim().slice(0, 200);
    }
    // Everything above is synchronous (no await), so taking the latch here is race-free.
    if (!checkoutLatchRef.current.tryEnter()) return;
    saleConfirmedRef.current = null;
    setCheckoutLoading(true);
    try {
      const pm = new Map<string, ProductItem>(products.map((p) => [p.variantId, p]));
      const payload={
        customerId:customer?.id,
        ...(discountReason ? { discountReason } : {}),
        items:items.map(i=>({
          variantId: i.isCustom ? undefined : i.variantId,
          isCustom: !!i.isCustom,
          productName:i.productName,
          variantName: i.isCustom ? "" : i.variantName,
          sku: i.isCustom ? (i.sku || "CUSTOM") : i.sku,
          quantity:i.quantity,
          unitPrice:i.unitPrice,
          costPrice:i.isCustom ? (i.costPrice ?? 0) : (pm.get(i.variantId)?.costPrice??0),
          discount:i.discountAmount??0,
          discountType:i.discountType==="percentage"?"PERCENTAGE":"FIXED",
          taxRate:taxRate,
          ...(i.scaleBarcodes?.length ? { scaleBarcodes: i.scaleBarcodes } : {}),
          ...(i.reloadType ? {
            reloadType: i.reloadType,
            reloadOperatorId: i.reloadOperatorId,
            reloadDenominationId: i.reloadDenominationId,
            reloadMsisdn: i.reloadMsisdn,
            reloadFaceValue: i.reloadFaceValue ?? i.unitPrice,
          } : {}),
        })),
        // each QR line carries the fee the cashier saw; the API refuses the sale (409) if its own figure differs
        payments: payments.map((p) => (p.method === "QR" ? { ...p, expectedQrFee: computeQrFee(p.amount, qrFeeSettings).feeAmount } : p)),
        discountAmount:discountAmount(),
        ...(walletOverpay > 0 ? { saveChangeAmount: walletOverpay, overpayToWallet: true } : {}),
        couponCode:couponCode??undefined,
        loyaltyPointsToRedeem:loyaltyPointsToRedeem>0?loyaltyPointsToRedeem:undefined,
        allowPartialPayment: payState.allowPartial || paidCheck + 0.01 < totalAmt,
        applyTierDiscount:true,
        notes:cartNotes,
        ...(helperEmployeeId ? { helperEmployeeId } : {}),
        ...(activeHeldBillId?{heldBillId:activeHeldBillId}:{}),
        ...(priceOverrideReasonRef.current ? { priceOverrideReason: priceOverrideReasonRef.current } : {}),
      };
      // Same cart retried (double click / timeout / reload) re-sends the same key → API returns the original sale.
      const clientRequestId = checkoutRequestKey(checkoutSignature(payload));
      const res=await api.post<{id?:string;invoiceNumber:string;total:number;changeDue:number;amountPaid?:number;paymentStatus?:string;idempotentReplay?:boolean}>("/pos/sale",{...payload, clientRequestId});
      const s=res.data;
      // The server has recorded the sale. From here on the idempotency key stays in place until the cart is reset,
      // so a failure of the on-screen finishing can never turn a retry into a second sale.
      saleConfirmedRef.current = s.invoiceNumber;
      priceOverrideReasonRef.current = "";
      const saleTotal = Number(s.total) || totalAmt;
      const cashTendered =
        payMethod === "CASH" && tenderPad.trim()
          ? parseFloat(tenderPad)
          : payMethod === "CASH"
            ? (payments.find((p) => p.method === "CASH")?.amount ?? 0)
            : undefined;
      const apiChange = Number(s.changeDue);
      const localChange =
        payMethod === "CASH" && cashTendered != null && Number.isFinite(cashTendered)
          ? Math.max(0, cashTendered - saleTotal)
          : 0;
      // Prefer the larger of API vs local — Partial-pay overpay can otherwise report changeDue=0.
      const resolvedChangeDue = Math.max(0, Math.max(
        Number.isFinite(apiChange) ? apiChange : 0,
        localChange,
      ) - walletOverpay); // the part kept on the wallet is not handed back
      const saleSnapshot = {
        items: [...items],
        subtotal: subtotal(),
        discount: discountAmount() + payState.couponDiscount + tierDiscountAmt + loyaltyDiscountAmt,
        tax: taxAmount(),
        customerName: customer?.name,
        paymentMethod: payments.map((p) => receiptPaymentLabel(p)).join(" + "),
        cashTendered: cashTendered != null && Number.isFinite(cashTendered) ? cashTendered : undefined,
        savings: items.reduce((sum, i) => {
          const lineDisc = calcPosLineDiscount(i);
          const mrpExtra = i.mrp && i.mrp > i.unitPrice ? (i.mrp - i.unitPrice) * i.quantity : 0;
          return sum + lineDisc + mrpExtra;
        }, 0) + discountAmount() + payState.couponDiscount + tierDiscountAmt + loyaltyDiscountAmt,
      };
      setTodayStats(prev=>({ ...prev, sales:prev.sales+saleTotal,orders:prev.orders+1,items:prev.items+items.reduce((a,i)=>a+i.quantity,0) }));
      if (customer?.id) {
        void Promise.all([
          api.get<ApiCustomerRow & {
            sales?: CustomerBillRow[];
            topProducts?: CustomerTopProduct[];
            totalOrders?: number;
            totalSpent?: number;
            creditAvailable?: number;
          }>(`/customers/${customer.id}`),
          api.get<{
            entries: CustomerHistoryEntry[];
            pageInfo: { hasMore: boolean; nextCursor: string | null };
            branchScope: { walletAndCreditEntriesOmitted: boolean; balancesAreAllBranches: boolean };
          }>(`/customers/${customer.id}/transaction-history?limit=5&recent=true`),
        ]).then(([{ data }, historyResponse]) => {
          // The bill was cleared right after the sale; this refresh arrives later and must not put the customer back
          // on the next bill. Only refresh the balances when the cart still holds this same customer.
          if (useCartStore.getState().customer?.id === customer.id) {
            setCustomer({
              ...customer,
              walletBalance: data.walletBalance ?? 0,
              outstandingBalance: data.creditBalance ?? 0,
              creditLimit: data.creditLimit ?? customer.creditLimit,
            });
          }
          setInlineCustomers((current) => current.map((entry) => entry.id === customer.id
            ? { ...entry, walletBalance: data.walletBalance ?? 0, creditBalance: data.creditBalance ?? 0, creditLimit: data.creditLimit ?? entry.creditLimit }
            : entry));
          setCustomerInsight((current) => current ? {
            ...current,
            sales: data.sales ?? current.sales,
            topProducts: data.topProducts ?? current.topProducts,
            totalOrders: data.totalOrders ?? current.totalOrders,
            totalSpent: data.totalSpent ?? current.totalSpent,
            walletBalance: data.walletBalance ?? 0,
            creditBalance: data.creditBalance ?? 0,
            creditLimit: data.creditLimit ?? 0,
            creditAvailable: data.creditAvailable ?? 0,
          } : current);
          setCustomerHistory(historyResponse.data.entries ?? []);
          setCustomerHistoryCursor(historyResponse.data.pageInfo?.nextCursor ?? null);
          setCustomerHistoryHasMore(Boolean(historyResponse.data.pageInfo?.hasMore));
          setCustomerHistoryBranchScope(historyResponse.data.branchScope ?? null);
          setCustomerHistoryFull(false);
        }).catch((error: unknown) => {
          toast.error(`Sale completed, but customer account refresh failed: ${(error as Error).message ?? "unknown error"}`);
        });
      }
      setThankYouSale({
        saleId: s.id,
        invoiceNumber: s.invoiceNumber,
        total: saleTotal,
        changeDue: resolvedChangeDue,
        paymentMethod: saleSnapshot.paymentMethod,
        items: saleSnapshot.items,
        customerName: saleSnapshot.customerName,
        cashTendered: saleSnapshot.cashTendered,
        manualDiscount: discount,
        manualDiscountType: discountType,
        couponDiscount: payState.couponDiscount,
        loyaltyPoints: loyaltyPointsToRedeem,
        customerTier: customer?.membershipTier ?? null,
      });
      if (waBillEnabled) {
        const phone = (customer?.phone ?? "").trim();
        if (!phone) {
          toast.message("WhatsApp bill skipped — select a customer with a phone number.");
        } else {
          const itemsSummary = saleSnapshot.items
            .slice(0, 12)
            .map((i) => `• ${i.productName}${i.variantName ? ` (${i.variantName})` : ""} ×${i.quantity}`)
            .join("\n");
          void (async () => {
            try {
              const wa = await api.get<{ status?: string }>("/whatsapp/status");
              if (wa.data?.status !== "connected") {
                toast.message("WhatsApp not connected — bill not sent. Connect QR in Settings → WhatsApp.");
                return;
              }
              if (s.id) {
                // Same text as the "Copy bill message" button: shop template, real invoice, current credit balance.
                await api.post("/whatsapp/send-sale-bill", { saleId: s.id, phone });
              } else {
                await api.post("/whatsapp/send-bill", {
                  phone,
                  invoiceNumber: s.invoiceNumber,
                  customerName: saleSnapshot.customerName,
                  total: formatNumber(s.total),
                  paymentMethod: saleSnapshot.paymentMethod,
                  itemsSummary,
                  shopName: receiptSettings.shopName || APP_NAME,
                });
              }
              toast.success(`Bill sent on WhatsApp · ${phone}`);
            } catch (e) {
              toast.error((e as Error).message ?? "WhatsApp send failed");
            }
          })();
        }
      }
      // Checkout tax is per-bill: remember rate for next toggle, then turn OFF for the next sale
      if (taxRate > 0) writePosSavedTaxRate(taxRate);
      clearCart();
      setTaxRate(0);
      clearCheckoutRequestKey(); // the cart is reset: the next cart gets a fresh key
      saleConfirmedRef.current = null;
      setNumpad("");setSelectedCartIdx(-1);setCartNotes("");setDiscountInput("");setDiscountEditType("percentage");setPendingDiscountApproval(null);setCheckoutOpen(false);
      setHelperEmployeeId(""); setGiftVoucherCode(""); setChequeNumber(""); setCardLast4(""); setPayBankAccountId(""); setPayQrCodeId("");
      setEditingCartQtyIdx(null);
      setPayState({ splitMode:false, paymentLines:[{method:"CASH",amount:""}], allowPartial:false, couponCode:"", couponDiscount:0, tierDiscountPct:0, currency:payState.currency });
      setPartialPayAmount("");
      setActiveNav("products");
      playPosSound("sale_ok", soundAlerts);
      // Always print receipt after sale (cashier workflow). Print server / thermal often kicks cash drawer on cash.
      {
        const receipt: SaleReceipt = {
          invoiceNumber: s.invoiceNumber,
          total: saleTotal,
          changeDue: resolvedChangeDue,
          paymentMethod: saleSnapshot.paymentMethod,
          customerName: saleSnapshot.customerName,
          items: saleSnapshot.items.map((i) => cartLineToReceiptItem(i)),
          subtotal: saleSnapshot.subtotal,
          discount: saleSnapshot.discount,
          tax: saleSnapshot.tax,
          savings: saleSnapshot.savings,
          cashTendered: saleSnapshot.cashTendered,
        };
        void executeReceiptPrint({
          html: buildReceiptHtml(receipt),
          printType: "SALE",
          invoiceNumber: s.invoiceNumber,
          settings: { ...receiptSettings, autoPrintAfterSale: true },
          title: `Receipt ${s.invoiceNumber}`,
        }).catch((e) => toast.error((e as Error).message ?? "Receipt print failed"));
      }
      // Reset for next sale immediately — do not block scanner on full catalog reload
      setTimeout(() => searchRef.current?.focus(), 80);
      void loadHeldBills();
      applySoldStockLocally(saleSnapshot.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })));
      void loadTodayStats();
      void refreshPrinterStatus();
      const partialNote = s.paymentStatus === "PENDING" ? " (partial — balance on account)" : "";
      const changeNote = resolvedChangeDue > 0.009 ? ` · Change LKR ${formatNumber(resolvedChangeDue)}` : "";
      const replayNote = s.idempotentReplay ? " (already recorded — not charged twice)" : "";
      toast.success(`Sale complete · ${s.invoiceNumber} — ${payState.currency} ${saleTotal.toLocaleString()}${partialNote}${changeNote}${replayNote}`,{duration:3500});
    } catch(e:unknown){
      if (saleConfirmedRef.current) {
        // The sale IS recorded; only the screen update failed. Keep the key: pressing pay again returns this same
        // sale ("already recorded") and the customer will not be charged twice.
        toast.warning(`Sale ${saleConfirmedRef.current} was recorded, but the screen could not finish updating. The customer will not be charged twice - press Pay again to finish, or check Sales.`, { duration: 8000 });
        return;
      }
      const msg=(e as Error).message??"Checkout failed";
      toast.error(msg);
      if (/QR fee changed/i.test(msg)) void reloadPosTenantSettings(); // an admin changed the fee: show the new figure
      // Selling above MRP no longer asks for a reason (owner decision): an authorised manager/admin just sells.
      if (/no longer in catalog|variant that no longer exists/i.test(msg)) {
        clearCart();
        setSelectedCartIdx(-1);
      }
    } finally{setCheckoutLoading(false);checkoutLatchRef.current.leave();}
  },[items,checkoutLoading,activePayment,numpad,totalAmt,products,customer,discountAmount,couponCode,loyaltyPointsToRedeem,payState,clearCart,cartNotes,activeHeldBillId,helperEmployeeId,giftVoucherCode,chequeNumber,cardLast4,payBankAccountId,payQrCodeId,bankAccounts,soundAlerts,loadHeldBills,applySoldStockLocally,loadTodayStats,refreshPrinterStatus,pendingDiscountApproval,receiptSettings,buildReceiptHtml,waBillEnabled,qrFeeSettings,reloadPosTenantSettings,changeAmt,operatorCanSellBillOnly,taxRate,discount,discountType,partialPayAmount,posTenantSettings.discountPolicy]);

  /** Quick Pay reload: post as its own cash sale immediately — current cart is untouched. */
  const recordQuickReloadSale = React.useCallback(async (item: CartItem): Promise<boolean> => {
    const amount = Math.round(item.unitPrice * item.quantity * 100) / 100;
    if (!(amount > 0)) { toast.error("Reload amount must be greater than 0"); return false; }
    try {
      const reloadPayload = {
        customerId: customer?.id,
        items: [{
          isCustom: true,
          productName: item.productName,
          variantName: "",
          sku: item.sku || "RELOAD",
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          costPrice: item.costPrice ?? 0,
          discount: 0,
          discountType: "FIXED",
          taxRate: 0,
          reloadType: item.reloadType,
          reloadOperatorId: item.reloadOperatorId,
          reloadDenominationId: item.reloadDenominationId,
          reloadMsisdn: item.reloadMsisdn,
          reloadFaceValue: item.reloadFaceValue ?? item.unitPrice,
        }],
        payments: [{ method: "CASH", amount }],
        discountAmount: 0,
        applyTierDiscount: false,
        notes: "Quick Pay reload",
      };
      // Double tap on the same top-up re-sends the same key; the mobile number keeps different top-ups apart.
      const clientRequestId = checkoutRequestKey(
        `${checkoutSignature(reloadPayload)}|${item.reloadMsisdn ?? ""}`,
        "reload",
      );
      const res = await api.post<{ invoiceNumber: string; total: number; changeDue: number }>("/pos/sale", {
        ...reloadPayload,
        clientRequestId,
      });
      clearCheckoutRequestKey("reload");
      const s = res.data;
      const saleTotal = Number(s.total) || amount;
      setThankYouSale({
        invoiceNumber: s.invoiceNumber,
        total: saleTotal,
        changeDue: 0,
        paymentMethod: "CASH",
        items: [item],
        customerName: customer?.name,
        cashTendered: saleTotal,
      });
      setTodayStats((prev) => ({ ...prev, sales: prev.sales + saleTotal, orders: prev.orders + 1, items: prev.items + item.quantity }));
      playPosSound("sale_ok", soundAlerts);
      const receipt: SaleReceipt = {
        invoiceNumber: s.invoiceNumber,
        total: saleTotal,
        changeDue: 0,
        paymentMethod: "CASH",
        customerName: customer?.name,
        items: [cartLineToReceiptItem(item)],
        subtotal: saleTotal,
        discount: 0,
        tax: 0,
        cashTendered: saleTotal,
      };
      void executeReceiptPrint({
        html: buildReceiptHtml(receipt),
        printType: "SALE",
        invoiceNumber: s.invoiceNumber,
        settings: { ...receiptSettings, autoPrintAfterSale: true },
        title: `Receipt ${s.invoiceNumber}`,
      }).catch((e) => toast.error((e as Error).message ?? "Receipt print failed"));
      void loadTodayStats();
      toast.success(`Reload sale complete · ${s.invoiceNumber} — LKR ${formatNumber(saleTotal)}`, { duration: 3500 });
      return true;
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Reload sale failed");
      return false;
    }
  }, [customer, soundAlerts, receiptSettings, buildReceiptHtml, loadTodayStats]);

  // No-sale: open the drawer without a sale. The server checks the shift and records who, when and why;
  // the slip goes to the receipt printer, whose driver kicks the drawer as it does for a cash sale.
  const noSaleBusyRef = React.useRef(false);
  const openDrawerNoSale = React.useCallback(async () => {
    if (noSaleBusyRef.current) return;
    const raw = window.prompt("No sale: why are you opening the cash drawer? (e.g. change for a customer)");
    if (raw === null) return;
    const reason = raw.replace(/\s+/g, " ").trim();
    if (reason.length < 3) { toast.error("Give a reason (at least 3 characters)"); return; }
    noSaleBusyRef.current = true;
    try {
      const r = await api.post<{ at: string; countThisShift: number }>("/pos/no-sale", { reason: reason.slice(0, 200) });
      const s = receiptSettings;
      const pw = s.paperWidth === "58mm" ? "58mm" : "80mm";
      const at = new Date(r.data?.at ?? Date.now());
      const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
      const css = receiptThemeStyleBlock({ paperWidth: pw, fontSize: s.fontSize, theme: "light" });
      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>No sale</title><style>${css}</style></head><body>
<div class="hdr"><div class="shop">${esc(s.shopName || APP_NAME)}</div></div>
<div class="badge warn">*** NO SALE ***</div>
<div class="meta">
  <div class="row"><span>Date</span><span>${at.toLocaleDateString()} ${at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></div>
  <div class="row"><span>Cashier</span><span>${esc(activeCashier?.name ?? user?.name ?? "Cashier")}</span></div>
  <div class="row"><span>This shift</span><span>#${r.data?.countThisShift ?? 1}</span></div>
</div>
<hr class="d"/>
<div class="foot">Reason: ${esc(reason)}</div>
</body></html>`;
      try {
        await executeReceiptPrint({ html, printType: "TEST", invoiceNumber: "NO-SALE", settings: s, title: "No sale" });
        void refreshPrinterStatus();
      } catch (e) {
        toast.error(`No sale recorded, but the slip did not print: ${(e as Error).message ?? "print failed"}`);
        return;
      }
      toast.success("No sale recorded - drawer opened");
    } catch (e) {
      toast.error((e as Error).message ?? "Could not record the no sale");
    } finally {
      noSaleBusyRef.current = false;
    }
  }, [receiptSettings, activeCashier?.name, user?.name, refreshPrinterStatus]);

  const handleThermalPrint = React.useCallback(async () => {
    if (!items.length) { toast.error("Cart is empty"); return; }
    const s = receiptSettings;
    const pw = s.paperWidth === "58mm" ? "58mm" : "80mm";
    const now = new Date();
    const dateStr = `${now.toLocaleDateString()} ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    const rows = items.map((i) =>
      `<div class="item"><div class="iname">${receiptItemName(i.productName, i.variantName)}</div><div class="irow"><span class="q">${i.quantity} × ${receiptMoney(i.unitPrice)}</span><span class="a">${receiptMoney(i.quantity * i.unitPrice)}</span></div></div>`,
    ).join("");
    const logoHtml = s.logoUrl
      ? `<img class="logo" src="${resolvePublicAssetUrl(s.logoUrl)}" alt=""/>`
      : "";
    const css = receiptThemeStyleBlock({
      paperWidth: pw,
      fontSize: s.fontSize,
      // Thermal receipts must always stay printer-friendly (black on white).
      theme: "light",
    });
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Pre-Bill</title><style>${css}</style></head><body>
<div class="hdr">${logoHtml}<div class="shop">${s.shopName || APP_NAME}</div>${s.tagline ? `<div class="tag">${s.tagline}</div>` : ""}</div>
<div class="badge warn">Pre-Bill</div>
<div class="meta">
  <div class="row"><span>Date</span><span>${dateStr}</span></div>
  <div class="row"><span>Cashier</span><span>${activeCashier?.name ?? user?.name ?? "Admin"}</span></div>
</div>
<hr class="dbl"/>
<div class="sec">Items</div>
${rows}
<hr class="d"/>
<div class="tot"><span>TOTAL</span><span>${receiptMoney(totalAmt)}</span></div>
<hr class="d"/>
<div class="foot strong">Not a receipt — pending payment</div>
</body></html>`;
    try {
      await executeReceiptPrint({ html, printType: "PRE_BILL", settings: s, title: "Pre-Bill" });
      void refreshPrinterStatus();
    } catch (e) {
      toast.error((e as Error).message ?? "Print failed");
    }
  }, [items, totalAmt, receiptSettings, user, activeCashier, refreshPrinterStatus]);

  const setReceiptTheme = React.useCallback(async (theme: "light" | "dark") => {
    const next = { ...receiptSettings, receiptTheme: theme };
    try {
      localStorage.setItem("receipt_settings_cache", JSON.stringify(next));
    } catch { /* noop */ }
    setLocalPosTheme(theme);
    notifyReceiptSettingsUpdated();
    try {
      await api.put("/tenants/receipt-settings", next);
      toast.success(theme === "dark" ? "POS: Dark" : "POS: Light");
    } catch {
      // Keep terminal preference even if cashier can't save tenant settings
      toast.success(theme === "dark" ? "POS: Dark (this terminal)" : "POS: Light (this terminal)");
    }
  }, [receiptSettings]);

  const loadCustomerInsight = React.useCallback(async (customerId: string, quiet = false) => {
    const requestId = ++customerInsightRequestId.current;
    if (!customerId) {
      setCustomerInsight(null);
      setCustomerHistory([]);
      setPreviewCustomerId(null);
      return;
    }
    setPreviewCustomerId(customerId);
    if (!quiet) setCustomerInsightLoading(true);
    setCustomerInsightError(false);
    setCustomerHistoryError(false);
    try {
      const res = await api.get<{
        sales?: CustomerBillRow[];
        topProducts?: CustomerTopProduct[];
        outstandingSales?: CustomerBillRow[];
        totalOrders?: number;
        totalSpent?: number;
        walletBalance?: number;
        creditBalance?: number;
        creditLimit?: number;
        creditAvailable?: number;
      }>(`/customers/${customerId}`);
      if (requestId !== customerInsightRequestId.current) return;
      const data = res.data;
      setCustomerInsight({
        sales: Array.isArray(data.sales) ? data.sales : [],
        topProducts: Array.isArray(data.topProducts) ? data.topProducts : [],
        outstandingSales: Array.isArray(data.outstandingSales) ? data.outstandingSales : [],
        totalOrders: data.totalOrders,
        totalSpent: data.totalSpent,
        walletBalance: data.walletBalance,
        creditBalance: data.creditBalance,
        creditLimit: data.creditLimit,
        creditAvailable: data.creditAvailable,
      });
      setCustomerInsightError(false);
      try {
        const historyRes = await api.get<{
          entries: CustomerHistoryEntry[];
          pageInfo: { hasMore: boolean; nextCursor: string | null };
          branchScope: { walletAndCreditEntriesOmitted: boolean; balancesAreAllBranches: boolean };
        }>(`/customers/${customerId}/transaction-history?limit=5&recent=true`);
        if (requestId !== customerInsightRequestId.current) return;
        setCustomerHistory(Array.isArray(historyRes.data.entries) ? historyRes.data.entries : []);
        setCustomerHistoryCursor(historyRes.data.pageInfo?.nextCursor ?? null);
        setCustomerHistoryHasMore(Boolean(historyRes.data.pageInfo?.hasMore));
        setCustomerHistoryBranchScope(historyRes.data.branchScope ?? null);
        if (!quiet) setCustomerHistoryFull(false);
        setCustomerHistoryError(false);
      } catch (error) {
        if (requestId !== customerInsightRequestId.current) return;
        setCustomerHistoryError(true);
        if (!quiet) toast.error((error as Error).message ?? "Customer transaction history could not be loaded");
      }
    } catch (error) {
      if (requestId !== customerInsightRequestId.current) return;
      setCustomerInsightError(true);
      if (!quiet) toast.error((error as Error).message ?? "Customer account could not be loaded");
    } finally {
      if (requestId === customerInsightRequestId.current && !quiet) setCustomerInsightLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (activeNav !== "customers" || !previewCustomerId || customerHistoryFull) return;
    const timer = window.setInterval(() => {
      void loadCustomerInsight(previewCustomerId, true);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [activeNav, previewCustomerId, customerHistoryFull, loadCustomerInsight]);

  const loadCompleteCustomerHistory = React.useCallback(async (customerId: string, cursor?: string | null, append = false) => {
    setCustomerHistoryLoading(true);
    setCustomerHistoryError(false);
    setCustomerHistoryFull(true);
    try {
      const query = new URLSearchParams({ limit: "50" });
      if (cursor) query.set("cursor", cursor);
      const response = await api.get<{
        entries: CustomerHistoryEntry[];
        pageInfo: { hasMore: boolean; nextCursor: string | null };
        branchScope: { walletAndCreditEntriesOmitted: boolean; balancesAreAllBranches: boolean };
      }>(`/customers/${customerId}/transaction-history?${query.toString()}`);
      setCustomerHistory((current) => append ? [...current, ...response.data.entries] : response.data.entries);
      setCustomerHistoryCursor(response.data.pageInfo?.nextCursor ?? null);
      setCustomerHistoryHasMore(Boolean(response.data.pageInfo?.hasMore));
      setCustomerHistoryBranchScope(response.data.branchScope ?? null);
    } catch (error) {
      setCustomerHistoryError(true);
      toast.error((error as Error).message ?? "Complete customer history could not be loaded");
    } finally {
      setCustomerHistoryLoading(false);
    }
  }, []);

  const applyCustomer = React.useCallback((c: CustomerItem) => {
    if (!c?.id) { toast.error("Invalid customer — try again"); return; }
    setCustomer({
      id: c.id, name: c.name, phone: c.phone, email: c.email,
      membershipTier: (c.tier?.toLowerCase() ?? "bronze") as Customer["membershipTier"],
      loyaltyPoints: c.loyaltyPoints, walletBalance: c.walletBalance,
      totalPurchases: 0, totalSpent: 0,
      creditLimit: c.creditLimit, outstandingBalance: c.creditBalance,
      isActive: true, createdAt: new Date(),
    });
    setCartCustomerOpen(false);
    setCartShowNewCust(false);
    setCustomerSearch("");
    setCustomers([]);
    setShowNewCust(false);
    void loadCustomerInsight(c.id);
    toast.success(`${c.name} added to bill`);
  }, [setCustomer, loadCustomerInsight]);

  const payCustomerOutstanding = React.useCallback(async (customerId: string, customerName: string) => {
    const amt = parseFloat(creditPayAmount);
    if (!(amt > 0)) { toast.error("Enter payment amount"); return; }
    // No outstanding is fine: the whole amount is then saved to the customer's wallet (advance).
    if (creditPayMethod === "CHEQUE" && !creditPayChequeNumber.trim()) {
      toast.error("Enter cheque number");
      return;
    }
    if (creditPayMethod === "CARD" && !isValidCardLast4(creditPayCardLast4)) {
      toast.error("Enter the last 4 digits of the card");
      return;
    }
    setCreditPayBusy(true);
    try {
      const request = {
        amount: amt,
        paymentMethod: creditPayMethod,
        description: `POS credit settlement — ${customerName}`,
        ...(creditPayMethod === "CHEQUE"
          ? {
              chequeNumber: creditPayChequeNumber.trim(),
              chequeDueDate: creditPayChequeDue || undefined,
            }
          : {}),
        ...(creditPayMethod === "CARD" ? { cardLast4: creditPayCardLast4.trim() } : {}),
      };
      const requestSlot = `customer-payment:${customerId}` as const;
      const clientRequestId = checkoutRequestKey(JSON.stringify(request), requestSlot);
      const result = await api.post<{ creditBalance: number; walletBalance: number }>(`/customers/${customerId}/credit/payment`, {
        ...request,
        clientRequestId,
      });
      clearCheckoutRequestKey(requestSlot);
      toast.success(`Received LKR ${formatNumber(amt)} from ${customerName}`);
      setCreditPayAmount("");
      setCreditPayCardLast4("");
      setCreditPayChequeNumber("");
      setCreditPayChequeDue("");
      await loadCustomerInsight(customerId);
      if (customer?.id === customerId) {
        setCustomer({
          ...customer,
          outstandingBalance: result.data.creditBalance,
          walletBalance: result.data.walletBalance,
        });
      }
      setInlineCustomers((prev) =>
        prev.map((c) => (c.id === customerId ? { ...c, creditBalance: result.data.creditBalance, walletBalance: result.data.walletBalance } : c)),
      );
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Payment failed");
    } finally {
      setCreditPayBusy(false);
    }
  }, [creditPayAmount, creditPayMethod, creditPayChequeNumber, creditPayChequeDue, creditPayCardLast4, customerInsight?.creditBalance, customer, loadCustomerInsight, setCustomer]);

  const resetNewCustomerForm = React.useCallback(() => {
    setNewCustFirst("");
    setNewCustLast("");
    setNewCustPhone("");
    setNewCustEmail("");
    setNewCustCreditLimit("");
    setNewCustPayMode("7");
    setNewCustCustomDays("");
    setNewCustSalaryDate("");
  }, []);

  const closeRegisterCustomer = React.useCallback(() => {
    setShowNewCust(false);
    setCartShowNewCust(false);
  }, []);

  const openRegisterCustomer = React.useCallback((prefillPhone?: string) => {
    resetNewCustomerForm();
    const phone = (prefillPhone ?? "").trim();
    if (phone && /^\d[\d\s+()-]*$/.test(phone)) setNewCustPhone(phone.replace(/\s+/g, ""));
    // Always use the global modal flag — cart dropdown outside-click must not kill it
    setCartShowNewCust(false);
    setCartCustomerOpen(false);
    setShowNewCust(true);
  }, [resetNewCustomerForm]);

  const resolveNewCustomerCreditDays = React.useCallback((): number | null => {
    if (newCustPayMode === "7") return 7;
    if (newCustPayMode === "14") return 14;
    if (newCustPayMode === "custom") {
      const days = parseInt(newCustCustomDays.trim(), 10);
      if (!newCustCustomDays.trim() || isNaN(days) || days < 0) {
        toast.error("Enter valid custom pay days");
        return null;
      }
      return days;
    }
    if (!newCustSalaryDate.trim()) {
      toast.error("Select salary due date");
      return null;
    }
    const target = new Date(newCustSalaryDate);
    if (isNaN(target.getTime())) {
      toast.error("Invalid salary due date");
      return null;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    target.setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((target.getTime() - today.getTime()) / 86400000));
  }, [newCustPayMode, newCustCustomDays, newCustSalaryDate]);

  const saveNewCustomer = React.useCallback(async () => {
    if (!newCustFirst.trim() || !newCustPhone.trim()) { toast.error("First name and phone are required"); return; }
    const creditDays = resolveNewCustomerCreditDays();
    if (creditDays === null) return;
    let creditLimit: number | undefined;
    if (newCustCreditLimit.trim()) {
      creditLimit = parseFloat(newCustCreditLimit);
      if (isNaN(creditLimit) || creditLimit < 0) {
        toast.error("Credit limit must be a valid non-negative number");
        return;
      }
    }
    setNewCustSaving(true);
    try {
      const res = await api.post<ApiCustomerRow>("/customers", {
        firstName: newCustFirst.trim(),
        lastName: newCustLast.trim() || undefined,
        phone: newCustPhone.trim(),
        email: newCustEmail.trim() || undefined,
        creditDays,
        ...(creditLimit !== undefined ? { creditLimit } : {}),
      });
      const c = res.data;
      const item: CustomerItem = mapApiCustomer(c);
      applyCustomer(item);
      resetNewCustomerForm();
      closeRegisterCustomer();
      setInlineCustomerSearch("");
      setInlineCustomers([]);
      setCustomerSearch("");
      setCustomers([]);
      setCartCustomerOpen(false);
      toast.success(`${item.name} registered`);
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Failed to register customer");
    } finally {
      setNewCustSaving(false);
    }
  }, [
    newCustFirst, newCustLast, newCustPhone, newCustEmail, newCustCreditLimit,
    resolveNewCustomerCreditDays, resetNewCustomerForm, closeRegisterCustomer, applyCustomer,
  ]);

  const handleSplitBill = React.useCallback(async () => {
    if (selectedCartIdx < 0 || !items[selectedCartIdx]) {
      toast.error("Select a cart line (↑↓) then split");
      return;
    }
    const splitItem = items[selectedCartIdx];
    if (items.length <= 1) {
      toast.error("Add more items or use Hold Bill for the full cart");
      return;
    }
    try {
      const payload = getHoldPayload();
      await api.post("/pos/hold", {
        label: `Split · ${splitItem.productName}`,
        data: { ...payload, items: [splitItem], notes: `Split from active bill` },
      });
      removeItem(splitItem.variantId);
      setSelectedCartIdx(-1);
      await loadHeldBills();
      await loadProducts();
      toast.success(`${splitItem.productName} moved to held bills — checkout the rest`);
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Split bill failed");
    }
  }, [selectedCartIdx, items, getHoldPayload, removeItem, loadHeldBills, loadProducts]);

  React.useEffect(() => { setFocusedProductIdx(-1); }, [search, activeCategory, productCards.length]);
  React.useEffect(() => { setFocusedHeldIdx(0); }, [serverHeldBills.length]);
  React.useEffect(() => { setFocusedCustomerIdx(0); }, [customers.length, inlineCustomers.length, cartCustomerOpen]);

  const adjustSelectedQty = React.useCallback((delta: number) => {
    if (selectedCartIdx < 0) return;
    const it = items[selectedCartIdx];
    if (it) updateQuantity(it.variantId, it.quantity + delta);
  }, [selectedCartIdx, items, updateQuantity]);

  const removeSelectedCartItem = React.useCallback(() => {
    if (selectedCartIdx < 0) return;
    const it = items[selectedCartIdx];
    if (it) {
      removeItem(it.variantId);
      setSelectedCartIdx((i) => Math.max(-1, i - 1));
    }
  }, [selectedCartIdx, items, removeItem]);

  const openQtyEditForSelected = React.useCallback(() => {
    if (selectedCartIdx < 0) return;
    const it = items[selectedCartIdx];
    if (!it) return;
    setEditingCartQtyIdx(selectedCartIdx);
    setEditingCartQtyRaw(
      isPosWeightedProduct(it) ? String(cartQtyToGrams(it.quantity, it)) : String(it.quantity),
    );
  }, [selectedCartIdx, items]);

  const closeQtyPopup = React.useCallback(() => setAddPopup(null), []);
  const nextSaleGuardRef = React.useRef(createNextSaleGuard());
  const thankYouKeyRef = React.useRef<string | null>(null);
  thankYouKeyRef.current = thankYouSale ? (thankYouSale.saleId ?? thankYouSale.invoiceNumber ?? "sale") : null;
  const dismissSaleComplete = React.useCallback(() => {
    // Shared by F9, the Next Sale button and double clicks: acknowledge each sale once.
    if (!nextSaleGuardRef.current.tryAcknowledge(thankYouKeyRef.current)) return;
    setThankYouSale(null);
    setTimeout(() => {
      searchRef.current?.focus();
      searchRef.current?.select();
    }, 50);
  }, []);

  const keyboardCtx = React.useMemo(() => ({
    posOpen,
    pinLocked,
    saleCompleteOpen: !!thankYouSale,
    checkoutOpen,
    showShortcuts,
    showCustomerSearch: cartCustomerOpen,
    showHeldBills,
    showReload,
    showQuickProduct,
    showDemoProduct,
    popupOpen: showQuickExpense || showPriceCheck,
    closePopup: () => { setShowQuickExpense(false); setShowPriceCheck(false); },
    showDayEnd,
    qtyPopupOpen: !!addPopup,
    selectedProductName: selectedProductName ?? addPopup?.productName ?? null,
    activeNav,
    activePayment,
    itemsLength: items.length,
    selectedCartIdx,
    focusedProductIdx,
    focusedHeldIdx,
    focusedCustomerIdx,
    filteredProductsLength: productCards.length,
    serverHeldBillsLength: serverHeldBills.length,
    navItems,
    categories,
    activeCategory,
    customersLength: customers.length,
    inlineCustomersLength: inlineCustomers.length,
    customerModalListLength: customers.length,
    showNewCust: showNewCust || cartShowNewCust,
    inCheckout: checkoutOpen,
    searchRef,
    cartCustomerSearchRef,
    discountInputRef,
    barcodeBuffer,
    lastKeyTime,
    barcodeTimer,
    setShowShortcuts,
    setCheckoutOpen,
    setSelectedProductName: (v: string | null) => {
      setSelectedProductName(v);
      if (!v) setAddPopup(null);
    },
    setShowCustomerSearch: setCartCustomerOpen,
    setShowHeldBills,
    setShowReload,
    setShowQuickProduct,
    setShowDemoProduct,
    setCustomerSearch,
    setCustomers,
    setActiveNav,
    setActivePayment,
    setSelectedCartIdx,
    setFocusedProductIdx,
    setFocusedHeldIdx,
    setFocusedCustomerIdx,
    setActiveCategory,
    setShowNewCust: ((v: React.SetStateAction<boolean>) => {
      const next = typeof v === "function" ? v(showNewCust || cartShowNewCust) : v;
      if (next) openRegisterCustomer();
      else closeRegisterCustomer();
    }) as React.Dispatch<React.SetStateAction<boolean>>,
    setShowDayEnd,
    setPinLocked,
    setPinEntry,
    setPinError,
    lockCashier,
    closePos,
    dismissSaleComplete,
    handlePinEntry,
    scanAndAddProduct,
    handleSearchEnter,
    handleAddProduct,
    handleCardClick,
    handleNumpad,
    handleCheckout,
    handleHoldBill,
    handleRestoreHeldBill,
    handleDeleteHeldBill,
    handleSplitBill,
    handleThermalPrint,
    handleDayEnd,
    loadProducts,
    clearCart,
    setCustomer,
    updateQuantity,
    removeItem,
    adjustSelectedQty,
    removeSelectedCartItem,
    openQtyEditForSelected,
    closeQtyPopup,
    applyCustomer,
    toggleCheckoutPartial,
    toggleCheckoutSplit,
    focusCheckoutCoupon,
    focusCheckoutPartialPay,
    setQuickCash,
    quickCashAmounts,
    clearSearch: () => setSearch(""),
    payStateAllowPartial: payState.allowPartial,
    payStateSplitMode: payState.splitMode,
    openCartCustomer: openCartCustomerDropdown,
    openCashClose,
    showCashClose,
    closeCashClose,
    showTransferFunds,
    closeTransferFunds,
    setExactCashTender,
    focusCheckoutGiftOrCheque,
    getFilteredProduct: (idx: number) => productCards[idx]?.rep,
    getHeldBill: (idx: number) => serverHeldBills[idx],
    getCustomerModalItem: (idx: number) => customers[idx],
    getInlineCustomer: (idx: number) => inlineCustomers[idx],
    openReloadPopup,
    openQuickProductPopup,
    openDemoProductPopup,
  }), [
    posOpen, pinLocked, thankYouSale, checkoutOpen, showShortcuts, showHeldBills, showReload, showQuickProduct, showDemoProduct, showQuickExpense, showPriceCheck, showDayEnd, showCashClose, showTransferFunds,
    addPopup, selectedProductName, activeNav, activePayment, items.length, selectedCartIdx,
    focusedProductIdx, focusedHeldIdx, focusedCustomerIdx, productCards, serverHeldBills,
    navItems, categories, activeCategory, customers, inlineCustomers, showNewCust, cartShowNewCust, cartCustomerOpen,
    closePos, dismissSaleComplete, handlePinEntry, lockCashier, scanAndAddProduct, handleSearchEnter, handleAddProduct, handleCardClick,
    handleNumpad, handleCheckout, handleHoldBill, handleRestoreHeldBill, handleDeleteHeldBill,
    handleSplitBill, handleThermalPrint, handleDayEnd, loadProducts, clearCart, setCustomer,
    updateQuantity, removeItem, adjustSelectedQty, removeSelectedCartItem, openQtyEditForSelected, closeQtyPopup, applyCustomer,
    toggleCheckoutPartial, toggleCheckoutSplit, focusCheckoutCoupon, focusCheckoutPartialPay, setQuickCash, quickCashAmounts,
    openCartCustomerDropdown, openCashClose, closeCashClose, closeTransferFunds, setExactCashTender, focusCheckoutGiftOrCheque,
    openReloadPopup, openQuickProductPopup, openDemoProductPopup, openRegisterCustomer, closeRegisterCustomer, payState.allowPartial, payState.splitMode,
  ]);

  // The "E" shortcut and the feature bar still set activeNav="expenses": open the popup and stay on the products screen.
  React.useEffect(() => {
    if (activeNav !== "expenses") return;
    setShowQuickExpense(true);
    setActiveNav("products");
  }, [activeNav]);

  const handlePosNav = React.useCallback(
    (id: string) => {
      if (id === "hold-bills") {
        openHeldBillsPopup();
        return;
      }
      if (id === "wallet-deposit") {
        if (!customer?.id) {
          toast.error("Select a customer first, then deposit to their wallet");
          setActiveNav("customers");
          return;
        }
        setShowWalletDeposit(true);
        return;
      }
      if (id === "reload") {
        openReloadPopup();
        return;
      }
      if (id === "expenses") {
        setShowQuickExpense(true);
        return;
      }
      if (id === "quick-product") {
        openQuickProductPopup();
        return;
      }
      if (id === "demo-product") {
        openDemoProductPopup();
        return;
      }
      setActiveNav(id);
    },
    [openHeldBillsPopup, openReloadPopup, openQuickProductPopup, openDemoProductPopup, customer?.id],
  );

  React.useEffect(() => {
    if (activeNav === "hold-bills") openHeldBillsPopup();
  }, [activeNav, openHeldBillsPopup]);

  React.useEffect(() => {
    if (activeNav === "reload") openReloadPopup();
  }, [activeNav, openReloadPopup]);

  React.useEffect(() => {
    if (activeNav === "quick-product") openQuickProductPopup();
  }, [activeNav, openQuickProductPopup]);

  React.useEffect(() => {
    if (activeNav === "demo-product") openDemoProductPopup();
  }, [activeNav, openDemoProductPopup]);

  React.useEffect(() => {
    if (activeNav !== "customers" || !posOpen) return;
    const t = setTimeout(() => inlineCustomerSearchRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, [activeNav, posOpen]);

  usePosKeyboard(keyboardCtx as Parameters<typeof usePosKeyboard>[0]);

  React.useEffect(() => {
    if (pinLocked) {
      setSearch("");
      searchRef.current?.blur();
      return;
    }
    if (posOpen) {
      const t = setTimeout(() => searchRef.current?.focus(), 120);
      return () => clearTimeout(t);
    }
  }, [posOpen, pinLocked]);

  React.useEffect(() => {
    if (activeNav !== "customers") return;
    if (customer?.id) void loadCustomerInsight(customer.id);
  }, [activeNav, customer?.id, loadCustomerInsight]);

  //  Center content per nav 
  const renderCenter = (nav: string = activeNav) => {
    const lightUi = resolvePosUiMode(receiptSettings.receiptTheme) === "light";
    // PRODUCTS — scan-first (supermarket): the bill table replaces the product grid
    if (nav === "products" && posLayoutUi.scanFirst) return (
      <PosScanBillPanel
        items={items}
        search={search}
        loading={loading}
        productCards={productCards}
        focusedProductIdx={focusedProductIdx}
        allowNegativeStock={allowNegativeStock}
        selectedCartIdx={selectedCartIdx}
        lastAddedVariantId={lastAddedVariantId}
        editingCartQtyIdx={editingCartQtyIdx}
        editingCartQtyRaw={editingCartQtyRaw}
        variantLabel={(p) => variantDisplayLabel(p, profile)}
        onPickProduct={(p) => {
          // Same rule as Enter in the scan box: add one straight away unless options / qty must be chosen.
          const card = productCards.find((c) => c.rep.variantId === p.variantId);
          if (card && card.variants.length > 1) handleCardClick(p);
          else handleAddProduct(p);
          setSearch("");
          requestAnimationFrame(() => searchRef.current?.focus());
        }}
        onFocusResult={setFocusedProductIdx}
        onSelectLine={setSelectedCartIdx}
        onUpdateQty={updateQuantity}
        onRemove={(variantId, idx) => {
          removeItem(variantId);
          if (selectedCartIdx === idx) setSelectedCartIdx(-1);
        }}
        onEditQtyStart={(idx, raw) => {
          setEditingCartQtyIdx(idx);
          setEditingCartQtyRaw(raw);
        }}
        onEditQtyRawChange={setEditingCartQtyRaw}
        onEditQtyEnd={() => setEditingCartQtyIdx(null)}
      />
    );
    if (nav === "products") return (
      <PosProductsPanel
        posLayout={posLayout}
        lightUi={lightUi}
        loading={loading}
        categories={categories}
        activeCategory={activeCategory}
        onCategoryChange={setActiveCategory}
        productCards={productCards}
        focusedProductIdx={focusedProductIdx}
        selectedProductName={selectedProductName}
        addPopupProductName={addPopup?.productName ?? null}
        allowNegativeStock={allowNegativeStock}
        productPage={productPage}
        productTotalPages={productTotalPages}
        productTotal={productTotal}
        onLoadPage={(page) => void loadProducts({ page })}
        onProductFocus={setFocusedProductIdx}
        onProductClick={handleCardClick}
        popularItems={popularItems}
        recentScans={recentScans}
        products={products}
        variantLabel={(p) => variantDisplayLabel(p, profile)}
        onPopularAdd={(p) => handleAddProduct(p)}
        onRecentAdd={handleAddProduct}
        onClearRecent={() => setRecentScans([])}
        onViewAll={() => {
          setActiveCategory("All");
          setSearch("");
          searchRef.current?.focus();
        }}
      />
    );

    // QUICK PRODUCT + DEMO PRODUCT open as popups (see modals below)

    // QUICK EXPENSE
    // (opens as a popup — see the modals below)

    // QUICK GRN
    if (nav === "quick-grn") {
      return (
        <PosQuickGrnPanel
          onBack={() => {
            setActiveNav("products");
          }}
          onPosted={() => {
            setCheckoutOpen(false);
            setActiveNav("products");
            void loadProducts();
          }}
        />
      );
    }

    // CUSTOMERS
    if (nav === "customers") {
      const insightCustomer = previewCustomerId
        ? inlineCustomers.find((c) => c.id === previewCustomerId) ?? (customer?.id === previewCustomerId ? customer : null)
        : customer ?? null;
      const cf = posCustomerFormStyles(isPosLight);
      const warnRowStyle = { background: "var(--pos-warn-bg)", border: "1px solid var(--pos-warn-border)" } as const;
      const warnText = { color: "#ffffff" } as const;
      const warnSubtext = { color: "rgba(255,255,255,0.78)" } as const;
      return (
      <div className="flex flex-col h-full overflow-hidden p-4 gap-3">
        {/* Search bar + Register button */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4" style={{color: isPosLight ? "#334155" : "var(--pos-muted)"}}/>
            <input
              ref={inlineCustomerSearchRef}
              data-pos-customer-search
              value={inlineCustomerSearch}
              onChange={e=>{setInlineCustomerSearch(e.target.value);}}
              placeholder="Type phone number or name…"
              autoComplete="off"
              className="w-full pl-9 pr-9 h-10 rounded-xl text-sm outline-none"
              style={cf.input}
            />
            {inlineCustLoading&&<Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin" style={{color:"var(--pos-accent)"}}/>}
          </div>
          <button
            type="button"
            onClick={() => openRegisterCustomer(/^\d+$/.test(inlineCustomerSearch.trim()) ? inlineCustomerSearch.trim() : undefined)}
            data-pos-accent=""
            className="flex items-center gap-1.5 px-4 h-10 rounded-xl text-sm font-bold shrink-0 transition-all hover:opacity-90"
            style={{ background: "var(--pos-accent)", color: "#ffffff" }}
          >
            <Plus className="h-4 w-4"/>Register New
          </button>
        </div>
        {/* Active bill customer */}
        {customer ? (
          <div className="shrink-0 flex items-center gap-3 p-3 rounded-xl border" style={{background:"var(--pos-input)",borderColor:"var(--pos-success)"}}>
            <div className="h-10 w-10 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0" style={{background:"var(--pos-accent)"}}>{customer.name?.[0]}</div>
            <div className="flex-1 min-w-0"><p className="text-sm font-bold" style={{color:"var(--pos-text)"}}>{customer.name}</p><p className="text-xs" style={{color:"var(--pos-muted)"}}>{customer.phone}{showLoyalty ? <> · <span className="capitalize">{customer.membershipTier}</span> · {customer.loyaltyPoints} pts</> : null}</p></div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-lg shrink-0" style={{background:"var(--pos-success)",color:"#ffffff"}}>On bill</span>
            <button onClick={()=>{setCustomer(null);setCustomerInsight(null);setPreviewCustomerId(null);toast.info("Customer removed from bill");}} className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-white/10" style={{ border: "1px solid var(--pos-border)" }} aria-label="Remove from bill"><X className="h-4 w-4" style={{color:"var(--pos-muted)"}}/></button>
          </div>
        ) : (
          <div className="shrink-0 flex items-center gap-3 p-3 rounded-xl border border-dashed" style={{borderColor:"var(--pos-border)",background:"var(--pos-card)"}}>
            <User className="h-5 w-5 shrink-0" style={{color:"var(--pos-muted)"}}/>
            <p className="text-sm flex-1" style={{color:"var(--pos-muted)"}}>No {workspace.customerLabel.toLowerCase()} on bill — tap <span className="font-bold" style={{ color: "var(--pos-text)" }}>Select</span> below</p>
          </div>
        )}
        {/* List + insight */}
        <div className="flex-1 min-h-0 grid gap-3 lg:grid-cols-2" style={{gridTemplateColumns:"minmax(280px,1fr) minmax(300px,1.15fr)"}}>
          <div className="min-h-0 overflow-y-auto rounded-xl border p-2.5" style={{borderColor:"var(--pos-border)",background:"var(--pos-panel)"}}>
            {inlineCustomers.length===0&&!inlineCustomerSearch&&!inlineCustLoading&&<div className="flex flex-col items-center justify-center h-48" style={{color:"var(--pos-muted-2)"}}><Users className="h-12 w-12 mb-2 opacity-20"/><p className="text-sm">No customers yet — register a new customer</p></div>}
            {inlineCustomers.length===0&&inlineCustomerSearch&&!inlineCustLoading&&(
              <div className="flex flex-col items-center justify-center h-40 gap-3" style={{color:"var(--pos-muted-2)"}}>
                <AlertCircle className="h-8 w-8 opacity-30"/>
                <p className="text-sm">No customers found</p>
                <button type="button" onClick={()=>openRegisterCustomer(/^\d+$/.test(inlineCustomerSearch.trim())?inlineCustomerSearch.trim():undefined)} className="flex items-center gap-1.5 px-4 h-9 rounded-xl text-sm font-bold text-white" style={{background:"var(--pos-accent)"}}><Plus className="h-4 w-4"/>Register New Customer</button>
              </div>
            )}
            <div className="space-y-2">
              {inlineCustomers.map((c, cIdx)=>(
                <div key={c.id} role="button" tabIndex={0}
                  onClick={() => { setFocusedCustomerIdx(cIdx); void loadCustomerInsight(c.id); }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); applyCustomer(c); } }}
                  className="flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer"
                  style={{background:focusedCustomerIdx===cIdx||previewCustomerId===c.id?"var(--pos-input)":"var(--pos-card)",borderColor:customer?.id===c.id?"var(--pos-success)":focusedCustomerIdx===cIdx||previewCustomerId===c.id?"var(--pos-accent)":"var(--pos-border)"}}>
                  <div className="h-10 w-10 rounded-full flex items-center justify-center text-white font-bold shrink-0" style={{background:"var(--pos-accent)"}}>{c.name?.[0]}</div>
                  <div className="flex-1 min-w-0"><p className="text-sm font-semibold truncate" style={{ color: "var(--pos-text)" }}>{c.name}</p><p className="text-xs truncate" style={{color:"var(--pos-muted)"}}>{c.phone}</p><div className="flex items-center gap-2 mt-0.5"><span className="text-[10px] font-bold capitalize" style={{color:TIER_COLOR[c.tier?.toLowerCase()??"bronze"]}}>{c.tier??"—"}</span>{showLoyalty && <span className="text-[10px]" style={{color:"var(--pos-muted-2)"}}>{c.loyaltyPoints} pts</span>}</div></div>
                  <button type="button" onClick={(e) => { e.stopPropagation(); applyCustomer(c); }} className="min-w-[5.5rem] px-3 py-2 rounded-lg text-[11px] font-bold text-white transition-all hover:opacity-90 shrink-0 flex items-center justify-center gap-1" style={{background:customer?.id===c.id?"var(--pos-success)":"var(--pos-accent)"}}>{customer?.id===c.id?<><Check className="h-3 w-3"/> Selected</>:"Select"}</button>
                </div>
              ))}
            </div>
          </div>
          <div className="min-h-0 overflow-y-auto rounded-xl border p-3 flex flex-col gap-4" style={{borderColor:"var(--pos-border)",background:"var(--pos-panel)"}}>
            {!previewCustomerId && !customer ? (
              <div className="flex flex-col items-center justify-center flex-1" style={{color:"var(--pos-muted-2)"}}>
                <FileText className="h-12 w-12 mb-2 opacity-20"/>
                <p className="text-sm font-medium">Customer history</p>
                <p className="text-xs mt-1 text-center opacity-70">Tap a customer to preview bills & top products, then Select to add to bill</p>
              </div>
            ) : customerInsightLoading ? (
              <LoadingCenter className="flex-1 py-0" size={80} />
            ) : (
              <>
                <div className="shrink-0 pb-3 border-b" style={{ borderColor: "var(--pos-border)" }}>
                  <p className="text-sm font-bold truncate" style={{ color: "var(--pos-text)" }}>{insightCustomer?.name ?? "Customer"}</p>
                  {insightCustomer?.phone && <p className="text-[10px]" style={{ color: "var(--pos-muted)" }}>{insightCustomer.phone}</p>}
                  <p className="text-xs mt-0.5" style={{color:"var(--pos-muted)"}}>
                    {typeof customerInsight?.totalOrders === "number" ? `${customerInsight.totalOrders} orders` : `${customerInsight?.sales.length ?? 0} recent bills`}
                    {typeof customerInsight?.totalSpent === "number" ? ` · LKR ${formatNumber(customerInsight.totalSpent)} spent` : ""}
                  </p>
                  <div className="grid grid-cols-2 gap-2 mt-3">
                    <div className="rounded-lg px-3 py-2" style={{ background: "var(--pos-card)", border: "1px solid var(--pos-border)" }}>
                      <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: "var(--pos-muted)" }}>Available wallet</p>
                      <p className="text-sm font-bold tabular-nums" style={{ color: "var(--pos-success-soft)" }}>LKR {formatNumber(customerInsight?.walletBalance ?? 0)}</p>
                    </div>
                    <div className="rounded-lg px-3 py-2" style={{ background: "var(--pos-card)", border: "1px solid var(--pos-border)" }}>
                      <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: "var(--pos-muted)" }}>Outstanding credit</p>
                      <p className="text-sm font-bold tabular-nums" style={warnText}>LKR {formatNumber(customerInsight?.creditBalance ?? 0)}</p>
                    </div>
                  </div>
                  <p className="text-[10px] mt-2" style={{ color: "var(--pos-muted)" }}>
                    Credit limit LKR {formatNumber(customerInsight?.creditLimit ?? 0)} · Available LKR {formatNumber(customerInsight?.creditAvailable ?? 0)}
                  </p>
                </div>
                {previewCustomerId && (
                  <div className="shrink-0 rounded-xl border p-3 space-y-2" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
                    <p className="text-xs font-bold uppercase tracking-wide" style={{color:"var(--pos-muted)"}}>Settle outstanding</p>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={0.01}
                        step="0.01"
                        value={creditPayAmount}
                        onChange={(e) => setCreditPayAmount(e.target.value)}
                        placeholder={(customerInsight?.creditBalance ?? 0) > 0
                          ? `Owed ${formatNumber(customerInsight?.creditBalance ?? 0)} · extra goes to wallet`
                          : "Amount (saved to wallet)"}
                        className="flex-1 h-9 rounded-xl px-3 text-sm text-white outline-none"
                        style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}
                      />
                      <select
                        value={creditPayMethod}
                        onChange={(e) => setCreditPayMethod(e.target.value)}
                        className="h-9 rounded-xl px-2 text-xs text-white outline-none"
                        style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}
                      >
                        <option value="CASH">Cash</option>
                        <option value="CARD">Card</option>
                        <option value="UPI">UPI</option>
                        <option value="BANK_TRANSFER">Bank</option>
                        <option value="CHEQUE">Cheque</option>
                      </select>
                    </div>
                    {Number(creditPayAmount) > 0 && Number(creditPayAmount) > (customerInsight?.creditBalance ?? 0) + 0.01 && (
                      <p className="text-xs font-semibold" style={{ color: "var(--pos-success)" }}>
                        + LKR {formatNumber(Number(creditPayAmount) - (customerInsight?.creditBalance ?? 0))} will be saved to wallet
                      </p>
                    )}
                    {creditPayMethod === "CARD" && (
                      <input
                        type="text"
                        value={creditPayCardLast4}
                        onChange={(e) => setCreditPayCardLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                        inputMode="numeric"
                        maxLength={4}
                        required
                        autoComplete="off"
                        aria-label="Card last 4 digits"
                        placeholder="Card last 4 digits"
                        className="h-9 w-full rounded-xl px-3 text-sm text-white outline-none font-mono tracking-widest"
                        style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}
                      />
                    )}
                    {creditPayMethod === "CHEQUE" && (
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={creditPayChequeNumber}
                          onChange={(e) => setCreditPayChequeNumber(e.target.value)}
                          placeholder="Cheque #"
                          className="h-9 rounded-xl px-3 text-sm text-white outline-none"
                          style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}
                        />
                        <input
                          type="date"
                          value={creditPayChequeDue}
                          min="2000-01-01"
                          max="2099-12-31"
                          onChange={(e) => setCreditPayChequeDue(e.target.value)}
                          title="Cheque Date — future dates allowed"
                          className="h-9 rounded-xl px-3 text-sm text-white outline-none"
                          style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)",colorScheme:"dark"}}
                        />
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={creditPayBusy || !(Number(creditPayAmount) > 0)}
                        className="w-full h-8 rounded-lg text-[10px] font-bold text-white disabled:opacity-40"
                        style={{background:"var(--pos-success-grad)"}}
                        onClick={() => void payCustomerOutstanding(previewCustomerId, insightCustomer?.name ?? "Customer")}
                      >
                        {creditPayBusy ? "Paying…" : "Receive payment"}
                      </button>
                    </div>
                  </div>
                )}
                <div className="rounded-xl border p-3 space-y-2" style={{ background: "var(--pos-card)", borderColor: "var(--pos-border)" }}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wide" style={{ color: "var(--pos-text)" }}>
                      {customerHistoryFull ? "Complete customer history" : "Recent account activity"}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={customerInsightLoading || customerHistoryLoading}
                        onClick={() => customerHistoryFull
                          ? void loadCompleteCustomerHistory(previewCustomerId!, null, false)
                          : void loadCustomerInsight(previewCustomerId!)}
                        className="text-[10px] font-bold underline disabled:opacity-50"
                        style={{ color: "var(--pos-accent-soft)" }}
                      >
                        Refresh
                      </button>
                      {!customerHistoryFull && (
                        <button
                          type="button"
                          onClick={() => void loadCompleteCustomerHistory(previewCustomerId!)}
                          className="text-[10px] font-bold underline"
                          style={{ color: "var(--pos-accent-soft)" }}
                        >
                          View full history
                        </button>
                      )}
                    </div>
                  </div>
                  {customerHistoryBranchScope?.walletAndCreditEntriesOmitted && (
                    <p className="text-[10px] leading-relaxed" style={{ color: "var(--pos-warn-soft)" }}>
                      Wallet and credit history is omitted for this branch-filtered view because account transactions have no branch attribution. Balances shown above are all-branch.
                    </p>
                  )}
                  {customerInsightError || customerHistoryError ? (
                    <div className="text-center py-2">
                      <p className="text-[10px] mb-2" style={{ color: "var(--pos-warn-soft)" }}>Customer history could not be loaded.</p>
                      <button
                        type="button"
                        onClick={() => customerHistoryFull
                          ? void loadCompleteCustomerHistory(previewCustomerId!, customerHistoryCursor, Boolean(customerHistoryCursor))
                          : void loadCustomerInsight(previewCustomerId!)}
                        className="text-[10px] font-bold underline"
                        style={{ color: "var(--pos-accent-soft)" }}
                      >
                        Retry
                      </button>
                    </div>
                  ) : customerHistory.length === 0 ? (
                    <p className="text-[10px] py-2 text-center" style={{ color: "var(--pos-muted)" }}>No customer transactions yet</p>
                  ) : (
                    <div className="space-y-1.5">
                      {customerHistory.map((entry) => {
                        const amount = ["CREDIT_SETTLEMENT", "WALLET_PAYMENT"].includes(entry.category)
                          ? -Math.abs(entry.amount)
                          : Math.abs(entry.amount);
                        const balanceEffect = [
                          entry.walletBalanceAfter !== null && entry.walletBalanceAfter !== undefined ? `Wallet ${formatNumber(entry.walletBalanceAfter)}` : null,
                          entry.creditBalanceAfter !== null && entry.creditBalanceAfter !== undefined ? `Credit ${formatNumber(entry.creditBalanceAfter)}` : null,
                        ].filter(Boolean).join(" · ");
                        const categoryLabel = entry.category.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
                        return (
                          <div key={entry.id} className="rounded-lg px-2.5 py-2" style={{ background: "var(--pos-panel)", border: "1px solid var(--pos-border)" }}>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-[10px] font-semibold truncate" style={{ color: "var(--pos-text)" }}>{categoryLabel}</p>
                                <p className="text-[10px] truncate" style={{ color: "var(--pos-muted)" }}>
                                  {new Date(entry.createdAt).toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short" })}
                                  {entry.reference ? ` · ${entry.reference}` : ""}
                                </p>
                                {entry.description && <p className="text-[10px] truncate" style={{ color: "var(--pos-muted)" }}>{entry.description}</p>}
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-[10px] font-bold tabular-nums" style={{ color: amount < 0 ? "var(--pos-success-soft)" : "var(--pos-text)" }}>
                                  {amount > 0 ? "+" : ""}LKR {formatNumber(amount)}
                                </p>
                                {balanceEffect && <p className="text-[9px] tabular-nums" style={{ color: "var(--pos-muted)" }}>{balanceEffect}</p>}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {customerHistoryFull && customerHistoryHasMore && !customerHistoryError && (
                    <button
                      type="button"
                      disabled={customerHistoryLoading}
                      onClick={() => void loadCompleteCustomerHistory(previewCustomerId!, customerHistoryCursor, true)}
                      className="w-full text-[10px] font-bold py-1 disabled:opacity-50"
                      style={{ color: "var(--pos-accent-soft)" }}
                    >
                      {customerHistoryLoading ? "Loading…" : "Load more transactions"}
                    </button>
                  )}
                </div>
                <div className="space-y-2 pt-1 border-t" style={{ borderColor: "var(--pos-border)" }}>
                  <div className="flex items-center gap-2 pt-2">
                    <Receipt className="h-3.5 w-3.5" style={{color:"var(--pos-accent)"}}/>
                    <p className="text-xs font-bold uppercase tracking-wide" style={{color:"var(--pos-text)"}}>Customer history</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(PAYMENT_METHOD_COLOR).map(([method, color]) => (
                      <span key={method} className="text-[9px] font-semibold px-2 py-1 rounded-md" style={{ color, background: `${color}22`, border: `1px solid ${color}66` }}>
                        {paymentMethodLabel(method)}
                      </span>
                    ))}
                  </div>
                  {(customerInsight?.sales.length ?? 0) === 0 ? (
                    <p className="text-xs py-3 text-center" style={{color:"var(--pos-muted-2)"}}>No customer history</p>
                  ) : (
                    <div className="space-y-1.5">
                      {customerInsight!.sales.map((sale) => {
                        const isPending = sale.paymentStatus === "PENDING";
                        const due = sale.balanceDue ?? (isPending ? sale.total - (sale.amountPaid ?? 0) : 0);
                        return (
                        <div key={sale.id} className="flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-lg" style={{background:isPending?"var(--pos-warn-bg)":"var(--pos-card)",border:`1px solid ${isPending?"var(--pos-warn-border)":"var(--pos-border)"}`}}>
                          <div className="min-w-0">
                            <p className="text-xs font-mono font-bold truncate" style={{color:isPending?"#ffffff":"var(--pos-accent)"}}>{sale.invoiceNumber}</p>
                            <p className="text-[10px] mt-0.5" style={{color:isPending?"rgba(255,255,255,0.78)":"var(--pos-muted)"}}>{new Date(sale.invoiceDate).toLocaleString([],{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})} · {sale._count?.items ?? 0} items{isPending && due > 0 ? ` · Due LKR ${formatNumber(due)}` : ""}</p>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {(sale.payments?.length ? sale.payments : [{ method: isPending ? "CREDIT" : "CASH", amount: sale.amountPaid ?? sale.total }]).map((payment, index) => {
                                const color = PAYMENT_METHOD_COLOR[payment.method] ?? "#f97316";
                                return <span key={`${payment.method}-${index}`} className="text-[9px] font-semibold px-1.5 py-0.5 rounded" style={{ color: isPending && payment.method === "CREDIT" ? "#ffffff" : color, background: isPending && payment.method === "CREDIT" ? "rgba(255,255,255,0.18)" : `${color}22` }}>{paymentMethodLabel(payment.method)} · LKR {formatNumber(payment.amount)}</span>;
                              })}
                            </div>
                          </div>
                          <p className="text-xs font-bold font-mono shrink-0 tabular-nums" style={{ color: isPending ? "#ffffff" : "var(--pos-text)" }}>LKR {formatNumber(sale.total)}</p>
                        </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="space-y-2 pt-1 border-t" style={{ borderColor: "var(--pos-border)" }}>
                  <div className="flex items-center gap-2 pt-2">
                    <TrendingUp className="h-3.5 w-3.5" style={{color:"var(--pos-success)"}}/>
                    <p className="text-xs font-bold uppercase tracking-wide" style={{color:"var(--pos-text)"}}>Top products</p>
                  </div>
                  {(customerInsight?.topProducts.length ?? 0) === 0 ? (
                    <p className="text-xs py-3 text-center" style={{color:"var(--pos-muted-2)"}}>No purchase history yet</p>
                  ) : (
                    <div className="space-y-1.5">
                      {customerInsight!.topProducts.map((p, idx) => (
                        <div key={`${p.variantId}-${idx}`} className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg" style={{background:"var(--pos-card)",border:"1px solid var(--pos-border)"}}>
                          <span className="h-6 w-6 rounded-md flex items-center justify-center text-[10px] font-bold shrink-0" style={{background:"rgba(16,185,129,0.15)",color:"var(--pos-success)"}}>{idx + 1}</span>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold truncate" style={{ color: "var(--pos-text)" }}>{p.productName}</p>
                            <p className="text-[10px]" style={{color:"var(--pos-muted)"}}>{p.qty} sold · LKR {formatNumber(p.spent)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      );
    }

    // HOLD BILLS
    if (nav === "hold-bills") return (
      <div className="flex flex-col h-full overflow-hidden p-4 gap-3">
        <div className="flex items-center justify-between shrink-0"><h2 className="text-white font-bold text-base">Held Bills <span className="text-sm font-normal" style={{color:"var(--pos-muted)"}}>({serverHeldBills.length})</span></h2><div className="flex gap-2"><button onClick={loadHeldBills} className="flex items-center gap-1.5 px-3 h-8 rounded-xl text-xs font-semibold border transition-all hover:bg-white/10" style={{borderColor:"var(--pos-border)",color:"var(--pos-muted)"}}><RefreshCw className={cn("h-3.5 w-3.5",holdsLoading&&"animate-spin")}/>Refresh</button><button onClick={()=>{if(items.length>0){handleHoldBill();}else toast.info("Cart is empty");}} className="flex items-center gap-1.5 px-3 h-8 rounded-xl text-xs font-semibold text-white" style={{background:"var(--pos-accent)"}}><PauseCircle className="h-3.5 w-3.5"/>Hold Current Bill</button></div></div>
        {holdsLoading?(<LoadingCenter className="flex-1 py-0" size={88} />):serverHeldBills.length===0?(<div className="flex flex-col items-center justify-center flex-1" style={{color:"var(--pos-muted-2)"}}><PauseCircle className="h-16 w-16 mb-3 opacity-20"/><p className="text-sm font-medium">No bills on hold</p><p className="text-xs mt-1">Hold the current cart with F3 — stock is reserved on the server</p></div>):(
          <div className="flex-1 overflow-y-auto grid gap-3" style={{gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))",alignContent:"start"}}>
            {serverHeldBills.map((bill,idx)=>{
              const billItems = bill.data?.items ?? [];
              const billTotal = billItems.reduce((a,i)=>a+i.unitPrice*i.quantity,0);
              const kbFocus = focusedHeldIdx === idx;
              return (
                <div key={bill.id} className="rounded-xl border p-3 flex flex-col gap-2 transition-all" style={{background:"var(--pos-card)",borderColor:kbFocus?"var(--pos-accent)":"var(--pos-border)",boxShadow:kbFocus?"0 0 0 2px rgba(var(--pos-accent-rgb),0.35)":"none"}}>
                  <div className="flex items-start justify-between"><div><p className="text-white text-xs font-bold">{bill.label ?? `Bill #${serverHeldBills.length-idx}`}</p><p className="text-[10px]" style={{color:"var(--pos-muted)"}}>{new Date(bill.createdAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}  {billItems.length} item(s)</p></div><span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{background:"var(--pos-warn-bg)",color:"var(--pos-warn)"}}>Reserved</span></div>
                  {bill.data?.customer&&<div className="flex items-center gap-2 px-2 py-1 rounded-lg" style={{background:"rgba(var(--pos-accent-rgb),0.1)"}}><User className="h-3 w-3" style={{color:"var(--pos-accent)"}}/><span className="text-xs text-white">{bill.data.customer.name}</span></div>}
                  <div className="space-y-0.5">{billItems.slice(0,3).map(i=><div key={i.variantId} className="flex justify-between text-[10px]"><span className="truncate flex-1 mr-2" style={{color:"var(--pos-text-secondary)"}}>{i.productName} {i.variantName} ×{i.quantity}</span><span className="font-mono" style={{color:"var(--pos-muted)"}}>LKR {formatNumber(i.unitPrice*i.quantity)}</span></div>)}{billItems.length>3&&<p className="text-[10px]" style={{color:"var(--pos-muted-2)"}}>+{billItems.length-3} more items</p>}</div>
                  <div className="flex items-center justify-between pt-1 border-t" style={{borderColor:"var(--pos-border)"}}><span className="text-white text-sm font-bold">LKR {formatNumber(billTotal)}</span><div className="flex gap-2"><button onClick={()=>handleDeleteHeldBill(bill.id)} className="px-2.5 h-7 rounded-lg text-[11px] font-semibold transition-all hover:opacity-80" style={{background:"rgba(239,68,68,0.15)",color:"#ef4444"}}>Delete</button><button onClick={()=>handleRestoreHeldBill(bill)} className="px-2.5 h-7 rounded-lg text-[11px] font-bold text-white transition-all hover:opacity-90" style={{background:"var(--pos-success)"}}>Restore</button></div></div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );

    // ORDERS — today's sales + reprint
    if (nav === "orders") return (
      <div className="flex flex-col h-full overflow-hidden p-4 gap-3">
        <div className="flex items-center justify-between shrink-0">
          <h2 className="pos-dup-title text-white font-bold text-base">
            {viewAllSales ? "Current Sales (Today)" : "My Sales (Today)"}
          </h2>
          <button onClick={loadOrders} className="flex items-center gap-1.5 px-3 h-8 rounded-xl text-xs font-semibold border transition-all hover:bg-white/10" style={{borderColor:"var(--pos-border)",color:"var(--pos-muted)"}}>
            <RefreshCw className={cn("h-3.5 w-3.5",ordersLoading&&"animate-spin")}/>Refresh
          </button>
        </div>
        {ordersLoading?(<LoadingCenter className="flex-1 py-0" size={88} />):orders.length===0?(<div className="flex flex-col items-center justify-center flex-1" style={{color:"var(--pos-muted-2)"}}><FileText className="h-16 w-16 mb-3 opacity-20"/><p className="text-sm">{viewAllSales ? "No sales today" : "No bills on this counter today"}</p><p className="text-xs mt-1 opacity-70">{viewAllSales ? "Branch sales appear here" : "Bills of the cashiers on this counter"}</p></div>):(
          <div className="flex-1 overflow-y-auto rounded-xl border" style={{borderColor:"var(--pos-border)"}}>
            <table className="w-full text-sm">
              <thead style={{position:"sticky",top:0,background:"var(--pos-panel)"}}><tr>{["Invoice","Customer","Items","Total","Method","Time","Status","Actions"].map(h=><th key={h} className="text-left px-3 py-2.5 text-[11px] font-semibold" style={{color:"var(--pos-muted)",borderBottom:"1px solid var(--pos-border)"}}>{h}</th>)}</tr></thead>
              <tbody>{orders.map((o,i)=>{const st=STATUS_STYLE[o.status]??{bg:"rgba(100,100,100,0.15)",color:"#9ca3af"};return(<tr key={o.id} style={{borderBottom:"1px solid var(--pos-border)",background:i%2===0?"transparent":"var(--pos-hover)"}}>
                <td className="px-3 py-2 font-mono text-xs font-bold" style={{color:"var(--pos-accent)"}}>{o.invoiceNumber}</td>
                <td className="px-3 py-2 text-xs text-white">{formatSaleCustomerName(o.customer)}</td>
                <td className="px-3 py-2 text-xs" style={{color:"var(--pos-muted)"}}>{o._count?.items??0}</td>
                <td className="px-3 py-2 text-xs font-bold font-mono text-white">LKR {formatNumber(o.total)}</td>
                <td className="px-3 py-2 text-xs" style={{color:"var(--pos-muted)"}}>{o.payments?.[0]?.method ?? o.paymentMethod ?? "-"}</td>
                <td className="px-3 py-2 text-xs" style={{color:"var(--pos-muted)"}}>{new Date(o.invoiceDate).toLocaleString([],{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})}</td>
                <td className="px-3 py-2"><span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{background:st.bg,color:st.color}}>{o.status}</span></td>
                <td className="px-3 py-2">
                  <div className="flex gap-1">
                    <button type="button" onClick={() => reprintSale(o.id)} disabled={reprintingId===o.id} className="text-[10px] font-bold px-2 py-1 rounded-lg text-white whitespace-nowrap disabled:opacity-50" style={{background:"rgba(var(--pos-accent-rgb),0.85)"}}>
                      {reprintingId===o.id ? <Loader2 className="inline h-3 w-3 animate-spin"/> : <Printer className="inline h-3 w-3 mr-0.5 -mt-0.5"/>}
                      Reprint
                    </button>
                    {adminBypass && (o.status==="COMPLETED" || o.status==="PARTIALLY_REFUNDED") && (
                      <button type="button" onClick={() => void voidSale(o.id, o.invoiceNumber)} disabled={voidingId===o.id} className="text-[10px] font-bold px-2 py-1 rounded-lg text-white whitespace-nowrap disabled:opacity-50" style={{background:"rgba(239,68,68,0.8)"}}>
                        {voidingId===o.id ? <Loader2 className="inline h-3 w-3 animate-spin"/> : <XCircle className="inline h-3 w-3 mr-0.5 -mt-0.5"/>}
                        Void
                      </button>
                    )}
                    {hasShopModule(profile,"warranty") && o.status==="COMPLETED" && (
                      <button type="button" onClick={()=>{setWarrantySaleId(o.id);setActiveNav("warranty");}} className="text-[10px] font-bold px-2 py-1 rounded-lg text-white whitespace-nowrap" style={{background:"rgba(16,185,129,0.7)"}}>
                        <Wrench className="inline h-3 w-3 mr-0.5 -mt-0.5"/>Claim
                      </button>
                    )}
                  </div>
                </td>
              </tr>);})}</tbody>
            </table>
          </div>
        )}
      </div>
    );

    // GIFT VOUCHERS
    if (nav === "vouchers") {
      const issueVoucher = async () => {
        const amt = parseFloat(voucherIssueAmt);
        if (!amt || amt <= 0) { toast.error("Enter voucher amount"); return; }
        setVoucherBusy(true);
        try {
          const r = await api.post<{ code: string; balance: number }>("/pos/gift-vouchers", {
            amount: amt,
            issuedToName: voucherIssueName || undefined,
          });
          toast.success(`Issued ${r.data.code} · LKR ${formatNumber(r.data.balance)}`);
          setVoucherIssueAmt(""); setVoucherIssueName("");
          loadVouchers();
        } catch (e: unknown) {
          toast.error((e as Error).message ?? "Issue failed");
        } finally {
          setVoucherBusy(false);
        }
      };
      return (
        <div className="flex flex-col h-full overflow-hidden p-4 gap-4">
          <h2 className="pos-dup-title text-white font-bold text-base">Gift Vouchers</h2>
          <div className="rounded-xl border p-4 space-y-3" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
            <p className="text-xs" style={{color:"var(--pos-muted)"}}>Issue a new gift voucher (redeem at checkout via Voucher payment)</p>
            <div className="grid grid-cols-2 gap-2">
              <Input type="number" placeholder="Amount (LKR)" value={voucherIssueAmt} onChange={(e)=>setVoucherIssueAmt(e.target.value)} className="bg-[var(--pos-input)] border-[var(--pos-border)] text-white" />
              <Input placeholder="Recipient name (optional)" value={voucherIssueName} onChange={(e)=>setVoucherIssueName(e.target.value)} className="bg-[var(--pos-input)] border-[var(--pos-border)] text-white" />
            </div>
            <button type="button" onClick={issueVoucher} disabled={voucherBusy} className="px-4 h-10 rounded-xl text-sm font-bold text-white disabled:opacity-50" style={{background:"var(--pos-accent)"}}>
              {voucherBusy ? <Loader2 className="h-4 w-4 animate-spin inline mr-2"/> : <Gift className="h-4 w-4 inline mr-2"/>}
              Issue Voucher
            </button>
          </div>
          <div className="flex-1 overflow-y-auto rounded-xl border" style={{borderColor:"var(--pos-border)"}}>
            <table className="w-full text-sm">
              <thead style={{position:"sticky",top:0,background:"var(--pos-panel)"}}>
                <tr>{["Code","Balance","Initial","Status"].map(h=><th key={h} className="text-left px-3 py-2 text-[11px]" style={{color:"var(--pos-muted)"}}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {vouchers.map((v)=>(
                  <tr key={v.id} className="border-t" style={{borderColor:"var(--pos-border)"}}>
                    <td className="px-3 py-2 font-mono text-xs text-white">{v.code}</td>
                    <td className="px-3 py-2 text-xs" style={{ color: "var(--pos-success-soft)" }}>LKR {formatNumber(v.balance)}</td>
                    <td className="px-3 py-2 text-xs" style={{color:"var(--pos-muted)"}}>LKR {formatNumber(v.initialAmount)}</td>
                    <td className="px-3 py-2 text-xs" style={{color:"var(--pos-text-secondary)"}}>{v.status}</td>
                  </tr>
                ))}
                {!vouchers.length && <tr><td colSpan={4} className="px-3 py-8 text-center text-sm" style={{color:"var(--pos-muted-2)"}}>No vouchers yet</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    // WARRANTY (Spare Parts)
    if (nav === "warranty") {
      return (
        <PosWarrantyPanel
          initialSaleId={warrantySaleId}
          onInitialSaleConsumed={() => setWarrantySaleId(null)}
        />
      );
    }

    // RETURNS FLOW
    if (nav === "returns") {
      const REASONS = returnReasons;
      const selectedItems = mapEntries(returnItems).filter(([, s]) => s.qty > 0);
      const refundTotal = selectedItems.reduce((a, [, s]) => a + s.unitPrice * s.qty, 0);
      const selectedExchangeItems = mapEntries(exchangeItems).filter(([, s]) => s.qty > 0);
      const exchangeTotal = selectedExchangeItems.reduce((a, [, s]) => a + s.unitPrice * s.qty, 0);
      const netRefund = returnType === "EXCHANGE" ? Math.max(0, refundTotal - exchangeTotal) : refundTotal;
      const exchangeDue = returnType === "EXCHANGE" ? Math.max(0, exchangeTotal - refundTotal) : 0;
      const exchangeProducts = products.filter(p=>{const q=exchangeSearch.toLowerCase();return !q||p.productName.toLowerCase().includes(q)||p.variantName.toLowerCase().includes(q)||p.sku.toLowerCase().includes(q)||p.color?.toLowerCase().includes(q)||p.size?.toLowerCase().includes(q);}).slice(0,30);
      const isClothingPos = profile.type === ShopType.CLOTHING;
      const selectedReturnLines = returnSale
        ? returnSale.items.filter((it) => (returnItems.get(it.variantId)?.qty ?? 0) > 0)
        : [];
      const sizeSwapSource = selectedReturnLines[0] ?? null;
      const sizeSwapOptions: SizeSwapOption[] | undefined = sizeSwapSource
        ? products
            .filter((p) => p.productId && sizeSwapSource.productId && p.productId === sizeSwapSource.productId)
            .map((p) => ({
              id: p.variantId,
              size: p.size,
              color: p.color,
              sku: p.sku,
              sellingPrice: p.unitPrice,
              productName: p.productName,
              stock: p.stock,
              variantName: p.variantName,
            }))
        : undefined;

      const searchSale = async () => {
        if (!returnQuery.trim()) return;
        setReturnSearchLoading(true);
        try { const r = await api.get<{data?:SaleRow[]}>(`/sales?search=${encodeURIComponent(returnQuery)}&limit=5`); setReturnSearchRes(parseApiList(r.data)); if(parseApiList(r.data).length===0) toast.error("No sales found"); }
        catch { toast.error("Search failed"); } finally { setReturnSearchLoading(false); }
      };

      const selectSale = async (row: SaleRow) => {
        setReturnSaleLoading(true);
        try {
          const r = await api.get<SaleDetail>(`/sales/${row.id}`);
          const detail = r.data;
          const items = (detail.items ?? []).map((it: SaleItemDetail & { variant?: { productId?: string; product?: { id?: string }; size?: string; color?: string } }) => ({
            ...it,
            productId: it.productId ?? it.variant?.productId ?? it.variant?.product?.id ?? products.find((p) => p.variantId === it.variantId)?.productId,
            size: it.size ?? it.variant?.size ?? products.find((p) => p.variantId === it.variantId)?.size,
            color: it.color ?? it.variant?.color ?? products.find((p) => p.variantId === it.variantId)?.color,
          }));
          setReturnSale({ ...detail, items });
          const m = new Map<string,ReturnItemSel>();
          for (const it of items) m.set(it.variantId, { qty: it.quantity, unitPrice: it.unitPrice, name: `${it.productName} ${it.variantName}`.trim(), maxQty: it.quantity });
          setReturnItems(m); setReturnStep("items");
        } catch { toast.error("Failed to load sale"); } finally { setReturnSaleLoading(false); }
      };

      const submitReturn = async () => {
        if (!returnSale || !returnReason || !selectedItems.length) return;
        if (returnType === "EXCHANGE" && !selectedExchangeItems.length) { toast.error("Select exchange item"); return; }
        if (returnType === "EXCHANGE" && exchangeDue > 0) {
          if (exchPayMethod === "CARD" && !/^\d{4}$/.test(exchPayLast4)) { toast.error("Enter the last 4 digits of the card"); return; }
          if ((exchPayMethod === "QR" || exchPayMethod === "BANK_TRANSFER") && !exchPayBank) { toast.error("Select the bank account the balance was paid into"); return; }
          const paid = parseFloat(exchPayAmount) || exchangeDue;
          if (paid + 0.004 < exchangeDue) { toast.error(`Collect LKR ${formatNumber(exchangeDue)} from the customer`); return; }
          if (exchPayMethod !== "CASH" && paid > exchangeDue + 0.004) { toast.error("Card / QR / bank must be the exact balance"); return; }
        }
        setReturnSubmitting(true);
        try {
          const r = await withManagerApproval("Approve refund", (headers) => api.post<{returnNumber:string;refundAmount:number;status?:string;exchangeSettlement?:{due:number;change:number;excess:number;excessAs:"REFUND"|"STORE_CREDIT"|null;collected:{method:string;amount:number}[]}|null}>("/returns", { clientRequestId: returnRequestKeyRef.current ?? (returnRequestKeyRef.current = newClientRequestId()), originalSaleId:returnSale.id, reason:returnReason, returnType, notes:returnNotes, restockItems:returnRestock, items:selectedItems.map(([variantId,s])=>({variantId,quantity:s.qty,unitPrice:s.unitPrice})), exchangePayments:returnType==="EXCHANGE"&&exchangeDue>0?[{method:exchPayMethod,amount:parseFloat(exchPayAmount)||exchangeDue,...(exchPayMethod==="CARD"?{cardLast4:exchPayLast4}:{}),...(exchPayMethod==="QR"||exchPayMethod==="BANK_TRANSFER"?{bankAccountId:exchPayBank}:{})}]:undefined, exchangeExcessAs:returnType==="EXCHANGE"&&netRefund>0?exchExcessAs:undefined, exchangeItems:returnType==="EXCHANGE"?selectedExchangeItems.map(([variantId,s])=>({variantId,quantity:s.qty,unitPrice:s.unitPrice,productName:s.name,variantName:s.name,sku:products.find(p=>p.variantId===variantId)?.sku})):undefined }, headers ? { headers } : undefined));
          setReturnResult({returnNumber:r.data.returnNumber,refundAmount:r.data.refundAmount,status:r.data.status,settlement:r.data.exchangeSettlement??null});
          returnRequestKeyRef.current = null;
          setReturnStep("done"); toast.success(`Return ${r.data.returnNumber} created`);
          await loadProducts();
        } catch(e:unknown){ toast.error(e instanceof ManagerApprovalCancelled ? "Refund not approved — nothing was refunded" : (e as Error).message??"Return failed"); } finally { setReturnSubmitting(false); }
      };

      return (
        <div className="flex flex-col h-full overflow-hidden p-4 gap-3">
          {/* HEADER + STEPS */}
          <div className="flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <h2 className="text-white font-bold text-base">Process Return</h2>
              <div className="flex items-center gap-1">
                {["search","items","confirm","done"].map((s,i)=>(
                  <React.Fragment key={s}>
                    <div className="flex items-center gap-1">
                      <div className="h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-bold" style={{background:["search","items","confirm","done"].indexOf(returnStep)>=i?"var(--pos-accent)":"var(--pos-input)",color:["search","items","confirm","done"].indexOf(returnStep)>=i?"#fff":"var(--pos-muted-2)"}}>{i+1}</div>
                      <span className="text-[10px] capitalize" style={{color:["search","items","confirm","done"].indexOf(returnStep)>=i?"var(--pos-text-secondary)":"var(--pos-muted-2)"}}>{s=="search"?"Find Sale":s=="items"?"Select Items":s=="confirm"?"Confirm":"Done"}</span>
                    </div>
                    {i<3&&<div className="w-6 h-px mx-1" style={{background:"var(--pos-border)"}}/>}
                  </React.Fragment>
                ))}
              </div>
            </div>
            {returnStep !== "search" && returnStep !== "done" && (
              <button onClick={()=>{setReturnStep("search");setReturnSale(null);setReturnSearchRes([]);}} className="flex items-center gap-1.5 px-3 h-7 rounded-lg text-xs" style={{color:"var(--pos-muted)",border:"1px solid var(--pos-border)"}}>← Back to Search</button>
            )}
          </div>

          {/* STEP 1: SEARCH */}
          {returnStep==="search"&&(
            <div className="flex-1 flex flex-col gap-3">
              <div className="flex gap-2">
                <input value={returnQuery} onChange={e=>setReturnQuery(e.target.value)} onKeyDown={e=>e.key==="Enter"&&searchSale()} placeholder="Enter invoice number or customer phone..." className="flex-1 h-10 px-4 rounded-xl text-sm text-white outline-none" style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}/>
                <button onClick={searchSale} disabled={returnSearchLoading||!returnQuery.trim()} className="px-5 h-10 rounded-xl text-sm font-bold text-white flex items-center gap-2 disabled:opacity-50 transition-all hover:opacity-90" style={{background:"var(--pos-accent)"}}>{returnSearchLoading?<Loader2 className="h-4 w-4 animate-spin"/>:<Search className="h-4 w-4"/>}Search</button>
              </div>
              {returnSearchRes.length > 0 && (
                <div className="flex-1 overflow-y-auto rounded-xl border" style={{borderColor:"var(--pos-border)"}}>
                  <div className="px-3 py-2 border-b" style={{borderColor:"var(--pos-border)"}}><p className="text-xs font-semibold" style={{color:"var(--pos-muted)"}}>{returnSearchRes.length} sale(s) found — click to select</p></div>
                  {returnSearchRes.map(row=>(
                    <button key={row.id} onClick={()=>selectSale(row)} disabled={returnSaleLoading} className="w-full flex items-center gap-4 px-4 py-3 hover:bg-white/5 transition-colors text-left border-b" style={{borderColor:"var(--pos-border)"}}>
                      {returnSaleLoading?<Loader2 className="h-4 w-4 animate-spin shrink-0" style={{color:"var(--pos-accent)"}}/>:<RotateCcw className="h-4 w-4 shrink-0" style={{color:"var(--pos-accent)"}}/>}
                      <div className="flex-1 min-w-0">
                        <p className="text-white font-bold text-sm font-mono">{row.invoiceNumber}</p>
                        <p className="text-xs" style={{color:"var(--pos-muted)"}}>{formatSaleCustomerName(row.customer)} · {new Date(row.invoiceDate).toLocaleDateString()}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-white font-bold text-sm">LKR {formatNumber(row.total)}</p>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{background:STATUS_STYLE[row.status]?.bg??"rgba(100,100,100,0.15)",color:STATUS_STYLE[row.status]?.color??"#9ca3af"}}>{row.status}</span>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0" style={{color:"var(--pos-muted-2)"}}/>
                    </button>
                  ))}
                </div>
              )}
              {returnSearchRes.length===0&&!returnSearchLoading&&(
                <div className="flex flex-col items-center justify-center flex-1" style={{color:"var(--pos-muted-2)"}}><RotateCcw className="h-16 w-16 mb-3 opacity-20"/><p className="text-sm font-medium">Search a sale to start a return</p><p className="text-xs mt-1">Enter invoice number like INV-001 or customer phone</p></div>
              )}
            </div>
          )}

          {/* STEP 2: SELECT ITEMS + REASON */}
          {returnStep==="items"&&returnSale&&(
            <div className="flex-1 flex gap-3 min-h-0 overflow-hidden">
              <div className="flex-1 flex flex-col gap-2 overflow-hidden">
                <div className="shrink-0 flex items-center gap-3 p-3 rounded-xl border" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
                  <div><p className="text-white font-bold text-sm font-mono">{returnSale.invoiceNumber}</p><p className="text-xs" style={{color:"var(--pos-muted)"}}>{formatSaleCustomerName(returnSale.customer)} · {new Date(returnSale.invoiceDate).toLocaleDateString()}</p></div>
                  <div className="ml-auto text-right"><p className="text-white font-bold">LKR {formatNumber(returnSale.total)}</p><span className="text-[10px]" style={{color:STATUS_STYLE[returnSale.status]?.color??"#9ca3af"}}>{returnSale.status}</span></div>
                </div>
                <p className="text-xs font-semibold shrink-0" style={{color:"var(--pos-muted)"}}>SELECT ITEMS TO RETURN</p>
                <div className="flex-1 overflow-y-auto space-y-1">
                  {returnSale.items.map(it=>{
                    const sel=returnItems.get(it.variantId);
                    const isSelected=(sel?.qty??0)>0;
                    return(
                      <div key={it.variantId} className="flex items-center gap-3 p-2.5 rounded-xl border transition-all" style={{background:isSelected?"rgba(var(--pos-accent-rgb),0.1)":"var(--pos-card)",borderColor:isSelected?"var(--pos-accent)":"var(--pos-border)"}}>
                        <button onClick={()=>setReturnItems(m=>{const n=new Map(m);const cur=n.get(it.variantId);if(cur){n.set(it.variantId,{...cur,qty:cur.qty>0?0:cur.maxQty});}return n;})} className="h-5 w-5 rounded border-2 flex items-center justify-center shrink-0 transition-all" style={{background:isSelected?"var(--pos-accent)":"transparent",borderColor:isSelected?"var(--pos-accent)":"var(--pos-border-strong)"}}>{isSelected&&<Check className="h-3 w-3 text-white"/>}</button>
                        <div className="flex-1 min-w-0">
                          <p className="text-white text-xs font-semibold truncate">{it.productName}</p>
                          <p className="text-[10px] truncate" style={{color:"var(--pos-muted)"}}>{it.variantName} · SKU: {it.sku}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button onClick={()=>setReturnItems(m=>{const n=new Map(m);const cur=n.get(it.variantId);if(cur&&cur.qty>0)n.set(it.variantId,{...cur,qty:cur.qty-1});return n;})} className="h-6 w-6 rounded flex items-center justify-center" style={{background:"var(--pos-input)"}}><Minus className="h-3 w-3 text-white"/></button>
                          <span className="text-white text-xs font-bold w-6 text-center">{sel?.qty??0}</span>
                          <button onClick={()=>setReturnItems(m=>{const n=new Map(m);const cur=n.get(it.variantId);if(cur&&cur.qty<cur.maxQty)n.set(it.variantId,{...cur,qty:cur.qty+1});return n;})} className="h-6 w-6 rounded flex items-center justify-center" style={{background:"var(--pos-input)"}}><Plus className="h-3 w-3 text-white"/></button>
                        </div>
                        <div className="text-right shrink-0 w-24">
                          <p className="text-white text-xs font-bold">LKR {formatNumber(it.unitPrice * (sel?.qty??0))}</p>
                          <p className="text-[10px]" style={{color:"var(--pos-muted)"}}>of {it.quantity} · LKR {formatNumber(it.unitPrice)} ea</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {returnType==="EXCHANGE"&&(
                  <div className="shrink-0 rounded-xl border p-2 space-y-2" style={{background:"var(--pos-panel)",borderColor:"var(--pos-border)",maxHeight:"280px"}}>
                    {isClothingPos && sizeSwapSource ? (
                      <SizeSwapPicker
                        appearance="pos"
                        productId={sizeSwapSource.productId}
                        sourceVariantId={sizeSwapSource.variantId}
                        color={sizeSwapSource.color}
                        options={sizeSwapOptions && sizeSwapOptions.length > 0 ? sizeSwapOptions : undefined}
                        selectedVariantId={mapEntries(exchangeItems).find(([, s]) => s.qty > 0)?.[0]}
                        onSelect={(opt) => {
                          const qty = returnItems.get(sizeSwapSource.variantId)?.qty || 1;
                          setExchangeItems((m) => {
                            const n = new Map<string, ReturnItemSel>();
                            n.set(opt.id, {
                              qty,
                              unitPrice: opt.sellingPrice,
                              name: `${opt.productName ?? sizeSwapSource.productName} ${opt.variantName ?? opt.size ?? ""}`.trim(),
                              maxQty: opt.stock ?? 999,
                            });
                            return n;
                          });
                          toast.success(`Exchange size ${opt.size ?? ""}`);
                        }}
                      />
                    ) : null}
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold shrink-0" style={{color:"var(--pos-muted)"}}>EXCHANGE ITEM</p>
                      <input value={exchangeSearch} onChange={e=>setExchangeSearch(e.target.value)} placeholder="Search product / SKU..." aria-label="Search product / SKU" className="flex-1 h-7 px-2 rounded-lg text-xs text-white outline-none" style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}/>
                    </div>
                    <div className="grid gap-1 overflow-y-auto" style={{gridTemplateColumns:"repeat(auto-fill,minmax(190px,1fr))",maxHeight:"170px"}}>
                      {exchangeProducts.map(p=>{
                        const ex=exchangeItems.get(p.variantId);
                        return(
                          <div key={p.variantId} className="flex items-center gap-2 p-2 rounded-lg border" style={{background:(ex?.qty??0)>0?"rgba(var(--pos-accent-rgb),0.12)":"var(--pos-card)",borderColor:(ex?.qty??0)>0?"var(--pos-accent)":"var(--pos-border)"}}>
                            <PosProductThumb url={p.imageUrl} name={p.productName} light={lightUi} className="h-8 w-8 rounded-lg shrink-0 overflow-hidden" fallbackBg={getCardBg(p.color, lightUi)} iconClassName="h-4 w-4" />
                            <div className="flex-1 min-w-0"><p className="text-white text-[11px] font-semibold truncate">{p.productName}</p><p className="text-[10px] truncate" style={{color:"var(--pos-muted)"}}>{p.variantName} · {p.sku}</p></div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button onClick={()=>setExchangeItems(m=>{const n=new Map(m);const cur=n.get(p.variantId);if(cur&&cur.qty>0)n.set(p.variantId,{...cur,qty:cur.qty-1});return n;})} className="h-5 w-5 rounded flex items-center justify-center" style={{background:"var(--pos-input)"}}><Minus className="h-2.5 w-2.5 text-white"/></button>
                              <span className="text-white text-xs font-bold w-4 text-center">{ex?.qty??0}</span>
                              <button onClick={()=>setExchangeItems(m=>{const n=new Map(m);const cur=n.get(p.variantId);n.set(p.variantId,{qty:(cur?.qty??0)+1,unitPrice:p.unitPrice,name:`${p.productName} ${p.variantName}`.trim(),maxQty:p.stock});return n;})} className="h-5 w-5 rounded flex items-center justify-center" style={{background:"var(--pos-input)"}}><Plus className="h-2.5 w-2.5 text-white"/></button>
                            </div>
                            <p className="text-[10px] font-bold shrink-0" style={{color:"var(--pos-price)"}}>LKR {formatNumber(p.unitPrice)}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className="w-56 flex flex-col gap-2 shrink-0">
                <p className="text-xs font-semibold" style={{color:"var(--pos-muted)"}}>RETURN TYPE</p>
                <div className="grid grid-cols-2 gap-1">
                  {[{v:"RETURN",l:"Refund"},{v:"EXCHANGE",l:"Exchange"}].map(t=>(
                    <button key={t.v} onClick={()=>setReturnType(t.v as "RETURN"|"EXCHANGE")} className="h-8 rounded-xl text-xs font-bold transition-all border" style={{background:returnType===t.v?"var(--pos-accent)":"var(--pos-card)",borderColor:returnType===t.v?"var(--pos-accent)":"var(--pos-border)",color:returnType===t.v?"#fff":"var(--pos-muted)"}}>{t.l}</button>
                  ))}
                </div>
                <p className="text-xs font-semibold" style={{color:"var(--pos-muted)"}}>RETURN REASON <span className="text-red-400">*</span></p>
                <div className="space-y-1">
                  {REASONS.map(r=>(
                    <button key={r.v} onClick={()=>setReturnReason(r.v)} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-left transition-all border" style={{background:returnReason===r.v?"rgba(var(--pos-accent-rgb),0.2)":"var(--pos-card)",borderColor:returnReason===r.v?"var(--pos-accent)":"var(--pos-border)",color:returnReason===r.v?"var(--pos-accent)":"var(--pos-muted)"}}>
                      {returnReason===r.v&&<Check className="h-3.5 w-3.5 shrink-0" style={{color:"var(--pos-accent)"}}/>}
                      {r.l}
                    </button>
                  ))}
                </div>
                <p className="text-xs font-semibold mt-1" style={{color:"var(--pos-muted)"}}>NOTES (optional)</p>
                <textarea value={returnNotes} onChange={e=>setReturnNotes(e.target.value)} rows={3} placeholder="Additional notes..." className="rounded-xl px-3 py-2 text-xs text-white outline-none resize-none" style={{background:"var(--pos-card)",border:"1px solid var(--pos-border)"}}/>
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl cursor-pointer border" style={{background:returnRestock?"rgba(16,185,129,0.1)":"var(--pos-card)",borderColor:returnRestock?"rgba(16,185,129,0.4)":"var(--pos-border)"}}>
                  <input type="checkbox" checked={returnRestock} onChange={e=>setReturnRestock(e.target.checked)} className="w-4 h-4 rounded accent-green-500"/>
                  <span className="text-xs font-semibold" style={{color:returnRestock?"var(--pos-success)":"var(--pos-muted)"}}>Restock returned items</span>
                </label>
                <div className="mt-auto p-3 rounded-xl border" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
                  <p className="text-xs" style={{color:"var(--pos-muted)"}}>Items selected: {selectedItems.length}</p>
                  <p className="text-white font-bold text-lg mt-1">LKR {formatNumber(refundTotal)}</p>
                  <p className="text-[10px]" style={{color:"var(--pos-muted)"}}>{returnType==="EXCHANGE"?"Return item value":"Refund amount"}</p>
                  {returnType==="EXCHANGE"&&(
                    <div className="mt-2 pt-2 border-t space-y-1" style={{borderColor:"var(--pos-border)"}}>
                      <div className="flex justify-between text-[10px]" style={{color:"var(--pos-muted)"}}><span>Exchange</span><span>LKR {formatNumber(exchangeTotal)}</span></div>
                      <div className="flex justify-between text-[10px]" style={{color:exchangeDue>0?"var(--pos-warn)":"var(--pos-success)"}}><span>{exchangeDue>0?"Customer Pays":"Refund"}</span><span>LKR {formatNumber(exchangeDue>0?exchangeDue:netRefund)}</span></div>
                    </div>
                  )}
                </div>
                <button onClick={()=>{if(!returnReason){toast.error("Select a reason");return;}if(!selectedItems.length){toast.error("Select at least one item");return;}setReturnStep("confirm");}} className="w-full h-9 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90" style={{background:"var(--pos-accent)"}}>Review Return →</button>
              </div>
            </div>
          )}

          {/* STEP 3: CONFIRM */}
          {returnStep==="confirm"&&returnSale&&(
            <div className="flex-1 flex flex-col gap-3 overflow-y-auto">
              <div className="rounded-xl border p-4" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
                <p className="text-xs font-semibold mb-3" style={{color:"var(--pos-muted)"}}>RETURN SUMMARY</p>
                <div className="grid grid-cols-2 gap-2 mb-3">
                  {[{l:"Original Invoice",v:returnSale.invoiceNumber},{l:"Customer",v:formatSaleCustomerName(returnSale.customer)},{l:"Type",v:returnType==="EXCHANGE"?"Exchange":"Refund"},{l:"Reason",v:REASONS.find(r=>r.v===returnReason)?.l??returnReason},{l:"Restock Items",v:returnRestock?"Yes":"No"},...(returnType==="EXCHANGE"?[{l:exchangeDue>0?"Customer Pays":"Refund",v:`LKR ${formatNumber(exchangeDue>0?exchangeDue:netRefund)}`}]:[])].map(f=>(
                    <div key={f.l}><p className="text-[10px]" style={{color:"var(--pos-muted)"}}>{f.l}</p><p className="text-white text-xs font-semibold mt-0.5" style={f.l==="Customer Pays"?{color:"var(--pos-warn)"}:f.l==="Refund"?{color:"var(--pos-success)"}:{}}>{f.v}</p></div>
                  ))}
                </div>
                {returnNotes&&<div className="mt-2"><p className="text-[10px]" style={{color:"var(--pos-muted)"}}>Notes</p><p className="text-white text-xs mt-0.5">{returnNotes}</p></div>}
              </div>
              <p className="text-xs font-semibold" style={{color:"var(--pos-muted)"}}>ITEMS BEING RETURNED</p>
              <div className="space-y-1">
                {selectedItems.map(([variantId,sel])=>(
                  <div key={variantId} className="flex items-center justify-between p-2.5 rounded-xl border" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
                    <p className="text-white text-xs font-semibold">{sel.name}</p>
                    <p className="text-xs font-mono" style={{color:"var(--pos-muted)"}}>×{sel.qty} · <span className="text-white font-bold">LKR {formatNumber(sel.unitPrice*sel.qty)}</span></p>
                  </div>
                ))}
              </div>
              {returnType==="EXCHANGE"&&(
                <>
                  <p className="text-xs font-semibold" style={{color:"var(--pos-muted)"}}>EXCHANGE ITEMS</p>
                  <div className="space-y-1">
                    {selectedExchangeItems.map(([variantId,sel])=>(
                      <div key={variantId} className="flex items-center justify-between p-2.5 rounded-xl border" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
                        <p className="text-white text-xs font-semibold">{sel.name}</p>
                        <p className="text-xs font-mono" style={{color:"var(--pos-muted)"}}>×{sel.qty} · <span className="text-white font-bold">LKR {formatNumber(sel.unitPrice*sel.qty)}</span></p>
                      </div>
                    ))}
                  </div>
                </>
              )}
              {returnType==="EXCHANGE"&&exchangeDue>0&&(
                <div className="p-3 rounded-xl border space-y-2" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
                  <p className="text-xs font-semibold" style={{color:"var(--pos-muted)"}}>COLLECT THE BALANCE</p>
                  <div className="flex flex-wrap gap-2">
                    {([["CASH","Cash"],["CARD","Card"],["QR","QR"],["BANK_TRANSFER","Bank"]] as const).map(([m,l])=>(
                      <button key={m} type="button" onClick={()=>setExchPayMethod(m)} aria-pressed={exchPayMethod===m} className="h-8 px-3 rounded-lg text-xs font-bold border" style={{background:exchPayMethod===m?"rgba(var(--pos-accent-rgb),0.2)":"transparent",borderColor:exchPayMethod===m?"var(--pos-accent)":"var(--pos-border)",color:"white"}}>{l}</button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input aria-label="Amount received" type="number" min={0} step="0.01" placeholder={formatNumber(exchangeDue)} value={exchPayAmount} onChange={e=>setExchPayAmount(e.target.value)} className="h-9 w-32 rounded-lg px-2 text-sm text-white border" style={{background:"var(--pos-input)",borderColor:"var(--pos-border)"}} />
                    {exchPayMethod==="CARD"&&<input aria-label="Card last 4 digits" inputMode="numeric" maxLength={4} placeholder="Last 4" value={exchPayLast4} onChange={e=>setExchPayLast4(e.target.value.replace(/\D/g,"").slice(0,4))} className="h-9 w-24 rounded-lg px-2 text-sm text-white border" style={{background:"var(--pos-input)",borderColor:"var(--pos-border)"}} />}
                    {(exchPayMethod==="QR"||exchPayMethod==="BANK_TRANSFER")&&(
                      <select aria-label="Bank account" value={exchPayBank} onChange={e=>setExchPayBank(e.target.value)} className="h-9 min-w-0 flex-1 rounded-lg px-2 text-sm text-white border" style={{background:"var(--pos-input)",borderColor:"var(--pos-border)"}}>
                        <option value="">{bankAccounts.length?"Paid into…":"No bank accounts"}</option>
                        {bankAccounts.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    )}
                  </div>
                  {exchPayMethod==="CASH"&&(parseFloat(exchPayAmount)||0)>exchangeDue&&<p className="text-xs" style={{color:"var(--pos-success)"}}>Change LKR {formatNumber((parseFloat(exchPayAmount)||0)-exchangeDue)}</p>}
                </div>
              )}
              {returnType==="EXCHANGE"&&netRefund>0&&(
                <div className="flex gap-2" role="radiogroup" aria-label="Excess value">
                  {([["REFUND","Refund the difference"],["STORE_CREDIT","Store credit"]] as const).map(([v,l])=>(
                    <button key={v} type="button" role="radio" aria-checked={exchExcessAs===v} disabled={v==="STORE_CREDIT"&&!returnSale?.customer} onClick={()=>setExchExcessAs(v)} className="h-8 px-3 rounded-lg text-xs font-bold border disabled:opacity-40" style={{background:exchExcessAs===v?"rgba(var(--pos-accent-rgb),0.2)":"transparent",borderColor:exchExcessAs===v?"var(--pos-accent)":"var(--pos-border)",color:"white"}}>{l}</button>
                  ))}
                </div>
              )}
              <div className="flex justify-between items-center p-4 rounded-xl border mt-1" style={{background:exchangeDue>0?"var(--pos-warn-bg)":"rgba(16,185,129,0.08)",borderColor:exchangeDue>0?"var(--pos-warn-border)":"rgba(16,185,129,0.3)"}}>
                <div>
                  <p className="text-xs" style={{color:exchangeDue>0?"var(--pos-warn)":"var(--pos-success)"}}>{exchangeDue>0?"Customer Pays Balance":"Total Refund Amount"}</p>
                  <p className="text-2xl font-bold text-white mt-0.5">LKR {formatNumber(exchangeDue>0?exchangeDue:netRefund)}</p>
                  {returnType==="EXCHANGE"&&<p className="text-[10px] mt-1" style={{color:"var(--pos-muted)"}}>Returned LKR {formatNumber(refundTotal)} - Exchange LKR {formatNumber(exchangeTotal)}</p>}
                </div>
                <button onClick={submitReturn} disabled={returnSubmitting} className="flex items-center gap-2 px-5 h-11 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50" style={{background:"var(--pos-success-grad)"}}>{returnSubmitting?<Loader2 className="h-4 w-4 animate-spin"/>:<Check className="h-4 w-4"/>}Confirm {returnType==="EXCHANGE"?"Exchange":"Return"}</button>
              </div>
            </div>
          )}

          {/* STEP 4: DONE */}
          {returnStep==="done"&&returnResult&&(
            <div className="flex-1 flex flex-col items-center justify-center gap-4">
              <div className="h-20 w-20 rounded-full flex items-center justify-center" style={{background:exchangeDue>0?"var(--pos-warn-bg)":"rgba(16,185,129,0.15)"}}>
                <CheckCircle2 className="h-10 w-10" style={{color:exchangeDue>0?"var(--pos-warn)":"var(--pos-success)"}}/>
              </div>
              <div className="text-center">
                <h3 className="text-white font-bold text-xl">{returnType==="EXCHANGE"?"Exchange":"Return"} Processed!</h3>
                <p className="text-xs mt-1 font-mono" style={{color:"var(--pos-muted)"}}>{returnResult.returnNumber}</p>
              </div>
              <div className="rounded-2xl border w-full max-w-sm overflow-hidden" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
                {returnType==="EXCHANGE"&&(
                  <div className="px-5 pt-4 pb-3 space-y-2 border-b" style={{borderColor:"var(--pos-border)"}}>
                    <div className="flex justify-between text-sm"><span style={{color:"var(--pos-muted)"}}>Returned value</span><span className="text-white font-semibold">LKR {formatNumber(refundTotal)}</span></div>
                    <div className="flex justify-between text-sm"><span style={{color:"var(--pos-muted)"}}>Exchange value</span><span className="text-white font-semibold">LKR {formatNumber(exchangeTotal)}</span></div>
                  </div>
                )}
                <div className="px-5 py-4 text-center">
                  {returnType==="EXCHANGE"&&exchangeDue>0&&(<>
                    <p className="text-sm font-semibold mb-1" style={{color:"var(--pos-warn)"}}>Customer Paid Balance</p>
                    <p className="text-4xl font-bold" style={{color:"var(--pos-warn)"}}>LKR {formatNumber(returnResult.settlement?.due ?? exchangeDue)}</p>
                    <p className="text-xs mt-2" style={{color:"var(--pos-muted)"}}>
                      {(returnResult.settlement?.collected ?? []).map((c) => `${c.method === "BANK_TRANSFER" ? "Bank" : c.method === "CASH" ? "Cash" : c.method === "CARD" ? "Card" : c.method} LKR ${formatNumber(c.amount)}`).join(" + ") || "Collected"}
                      {(returnResult.settlement?.change ?? 0) > 0 ? ` · Change LKR ${formatNumber(returnResult.settlement!.change)}` : ""}
                    </p>
                  </>)}
                  {returnType==="EXCHANGE"&&exchangeDue===0&&netRefund>0&&(<>
                    <p className="text-sm font-semibold mb-1" style={{color:"var(--pos-success)"}}>{returnResult.settlement?.excessAs === "STORE_CREDIT" ? "Store Credit" : "Refund to Customer"}</p>
                    <p className="text-4xl font-bold" style={{color:"var(--pos-success)"}}>LKR {formatNumber(returnResult.settlement?.excess ?? netRefund)}</p>
                    <p className="text-xs mt-2" style={{color:"var(--pos-muted)"}}>{returnResult.settlement?.excessAs === "STORE_CREDIT" ? "Added to the customer's wallet" : "Refunded to the original payment"}</p>
                  </>)}
                  {returnType==="EXCHANGE"&&exchangeDue===0&&netRefund===0&&(<>
                    <p className="text-sm font-semibold mb-1" style={{color:"var(--pos-accent)"}}>Even Exchange</p>
                    <p className="text-4xl font-bold" style={{color:"var(--pos-price)"}}>LKR 0.00</p>
                    <p className="text-xs mt-2" style={{color:"var(--pos-muted)"}}>Equal value — no money changes hands</p>
                  </>)}
                  {returnType!=="EXCHANGE"&&(<>
                    <p className="text-sm font-semibold mb-1" style={{color:"var(--pos-success)"}}>Refund Amount</p>
                    <p className="text-4xl font-bold" style={{color:"var(--pos-success)"}}>LKR {formatNumber(returnResult.refundAmount)}</p>
                  </>)}
                  <p className="text-xs mt-3 font-semibold px-3 py-1 rounded-full inline-block" style={{background:"rgba(var(--pos-accent-rgb),0.15)",color:"var(--pos-accent)"}}>{returnResult.status === "APPROVED" || returnResult.status === "COMPLETED" ? "Completed" : returnResult.status ? `${returnResult.status} · Awaiting Approval` : "Recorded"}</p>
                </div>
              </div>
              <div className="flex gap-3">
                <button onClick={()=>{
                  const w=window.open("","_blank","width=380,height=600");if(!w)return;
                  const isExc=returnType==="EXCHANGE";
                  const balanceLine=isExc
                    ?(exchangeDue>0
                      ?`<div class="row tot amb"><span>CUSTOMER PAYS</span><span>LKR ${exchangeDue.toFixed(2)}</span></div>`
                      :(netRefund>0
                        ?`<div class="row tot grn"><span>REFUND</span><span>LKR ${netRefund.toFixed(2)}</span></div>`
                        :`<div class="row tot blu"><span>EVEN EXCHANGE</span><span>LKR 0.00</span></div>`))
                    :`<div class="row tot grn"><span>REFUND</span><span>LKR ${returnResult.refundAmount.toFixed(2)}</span></div>`;
                  const exchRows=isExc&&selectedExchangeItems.length>0?`<hr class="d"/><div class="label">EXCHANGE ITEMS</div>${selectedExchangeItems.map(([,s])=>`<div class="row"><span>${s.name} ×${s.qty}</span><span>LKR ${(s.unitPrice*s.qty).toFixed(2)}</span></div>`).join("")}<div class="row sub"><span>Exchange Total</span><span>LKR ${exchangeTotal.toFixed(2)}</span></div>`:"";
                  w.document.write(`<!DOCTYPE html><html><head><title>${isExc?"Exchange":"Return"} Receipt</title><style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Courier New',monospace;font-size:12px;padding:6mm;max-width:80mm;margin:0 auto}h1{font-size:16px;font-weight:900;text-align:center}.sub{color:#666}.label{font-size:10px;font-weight:bold;margin:4px 0 2px}.d{border-top:1px dashed #000;margin:5px 0}.row{display:flex;justify-content:space-between;margin:2px 0}.tot{font-size:14px;font-weight:900;border-top:2px solid #000;padding-top:4px;margin-top:4px}.grn span:last-child{color:var(--pos-success-2)}.amb span:last-child{color:#b45309}.blu span:last-child{color:#2563eb}.foot{text-align:center;margin-top:8px;font-size:10px}@media print{@page{size:80mm auto}}</style></head><body><h1>${isExc?"EXCHANGE":"RETURN"} RECEIPT</h1><hr class="d"/><div class="row"><span>Ref:</span><span><b>${returnResult.returnNumber}</b></span></div><div class="row"><span>Date:</span><span>${new Date().toLocaleString()}</span></div><div class="row"><span>Invoice:</span><span>${returnSale?.invoiceNumber??""}</span></div><div class="row"><span>Customer:</span><span>${returnSale?.customer?.name??"Walk-in"}</span></div><div class="row"><span>Reason:</span><span>${REASONS.find(r=>r.v===returnReason)?.l??""}</span></div><hr class="d"/><div class="label">RETURNED ITEMS</div>${selectedItems.map(([,s])=>`<div class="row"><span>${s.name} ×${s.qty}</span><span>LKR ${(s.unitPrice*s.qty).toFixed(2)}</span></div>`).join("")}<div class="row sub"><span>Return Total</span><span>LKR ${refundTotal.toFixed(2)}</span></div>${exchRows}<hr class="d"/>${balanceLine}<div class="foot">*** ${isExc?"Exchange":"Return"} Processed · Awaiting Approval ***</div></body></html>`);
                  w.document.close();setTimeout(()=>{w.focus();w.print();setTimeout(()=>w.close(),500);},200);
                }} className="flex items-center gap-2 px-4 h-10 rounded-xl text-sm font-semibold border transition-all hover:bg-white/10" style={{borderColor:"var(--pos-border)",color:"var(--pos-text-secondary)"}}><Printer className="h-4 w-4"/>Print Receipt</button>
                <button onClick={()=>{setReturnStep("search");setReturnQuery("");setReturnSearchRes([]);setReturnSale(null);setReturnItems(new Map());setReturnReason("");setReturnNotes("");setReturnRestock(true);setReturnResult(null);setReturnType("RETURN");setExchangeItems(new Map());setExchangeSearch("");}} className="flex items-center gap-2 px-4 h-10 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90" style={{background:"var(--pos-accent)"}}><RotateCcw className="h-4 w-4"/>New Return</button>
              </div>
            </div>
          )}
        </div>
      );
    }

    // SETTINGS PANEL
    if (nav === "settings") {
      const pinIsSet = hasServerPin;
      const applyPosTax = (raw: number) => {
        const v = Math.min(100, Math.max(0, raw));
        if (v > 0) writePosSavedTaxRate(v);
        setTaxRate(v);
        toast.success(v === 0 ? "Tax disabled — no tax on POS sales" : `Tax ${v}% — applied from POS settings`);
      };
      return (
        <div className="h-full min-h-0 overflow-y-auto p-6 space-y-5">
          <h2 className="pos-dup-title text-white font-bold text-xl">POS Settings</h2>
          <div className="rounded-2xl border p-5 space-y-2" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
            <h3 className="text-white font-bold text-base mb-1">POS screen layout</h3>
            <p className="text-[11px]" style={{color:"var(--pos-muted)"}}>
              Active layout shell — all checkout, hold, reload & payment features come from {POS_LAYOUT_BRAIN}. Change layout in ERP Settings → POS Configuration.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="pos-layout-badge">{posLayoutMeta.label}</span>
              <span className="text-[11px]" style={{color:"var(--pos-text-soft)"}}>{posLayoutMeta.description}</span>
            </div>
          </div>
          {/* Phase 6 UX toggles */}
          <div className="rounded-2xl border p-5 space-y-3" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
            <h3 className="text-white font-bold text-base mb-1">Checkout Experience</h3>
            {([
              { key: "touch", label: "Touch Mode", desc: "Larger buttons & product tiles", icon: Hand, on: touchMode, set: (v: boolean) => { setTouchMode(writePosTouchMode(v)); } },
              { key: "sound", label: "Sound Alerts", desc: "Beep on scan / sale complete", icon: Volume2, on: soundAlerts, set: (v: boolean) => { setSoundAlerts(writePosSoundAlerts(v)); } },
              { key: "qty", label: "Add popup", desc: "After scan, confirm qty & selling price (OFF = instant cart)", icon: Package, on: confirmQtyPopup, set: (v: boolean) => { setConfirmQtyPopup(writePosQtyPopup(v)); } },
            ] as const).map((row) => (
              <div key={row.key} className="flex items-center gap-3 py-2 border-b last:border-0" style={{borderColor:"var(--pos-border)"}}>
                <div className="h-9 w-9 rounded-lg flex items-center justify-center" style={{background:"rgba(var(--pos-accent-rgb),0.15)"}}><row.icon className="h-4 w-4" style={{color:"var(--pos-accent)"}}/></div>
                <div className="flex-1">
                  <p className="text-white text-sm font-semibold">{row.label}</p>
                  <p className="text-[11px]" style={{color:"var(--pos-muted)"}}>{row.desc}</p>
                </div>
                <button type="button" onClick={() => row.set(!row.on)} className="px-3 h-8 rounded-lg text-xs font-bold" style={{background: row.on ? "var(--pos-success)" : "var(--pos-input)", color: row.on ? "#fff" : "var(--pos-muted)"}}>
                  {row.on ? "ON" : "OFF"}
                </button>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border p-5 space-y-3" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
            <h3 className="text-white font-bold text-base mb-1">Cart panel size</h3>
            <p className="text-[11px]" style={{color:"var(--pos-muted)"}}>
              Make the right cart wider or narrower. You can also drag the cart&apos;s left edge.
            </p>
            <div className="flex flex-wrap gap-2">
              {POS_CART_WIDTH_PRESETS.map((p) => {
                const active = Math.abs(cartWidth - p.px) < 8;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyCartWidth(p.px)}
                    className="h-10 min-w-[64px] px-3 rounded-xl text-sm font-bold transition-all"
                    style={{
                      background: active ? "var(--pos-accent)" : "var(--pos-input)",
                      color: active ? "#fff" : "var(--pos-muted)",
                      border: `1px solid ${active ? "var(--pos-accent)" : "var(--pos-border)"}`,
                    }}
                  >
                    {p.label}
                    <span className="block text-[10px] font-mono opacity-70">{p.px}px</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3 pt-1">
              <input
                type="range"
                min={POS_CART_WIDTH_MIN}
                max={POS_CART_WIDTH_MAX}
                step={10}
                value={cartWidth}
                onChange={(e) => applyCartWidth(parseInt(e.target.value, 10))}
                className="flex-1 accent-blue-500"
              />
              <span className="text-xs font-mono font-bold tabular-nums w-14 text-right" style={{ color: "var(--pos-text)" }}>{cartWidth}px</span>
            </div>
          </div>
          <div className="rounded-2xl border p-5 space-y-3" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
            <h3 className="text-white font-bold text-base mb-1">Product card size</h3>
            <p className="text-[11px]" style={{color:"var(--pos-muted)"}}>
              Smaller = more products per row. Larger = bigger image &amp; text.
            </p>
            <div className="flex flex-wrap gap-2">
              {POS_PRODUCT_CARD_SIZE_PRESETS.map((p) => {
                const active = productCardSize === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setProductCardSize(writePosProductCardSize(p.id));
                      toast.success(`Product cards: ${p.label}`);
                    }}
                    className="h-10 min-w-[52px] px-3 rounded-xl text-sm font-bold transition-all"
                    style={{
                      background: active ? "var(--pos-accent)" : "var(--pos-input)",
                      color: active ? "#fff" : "var(--pos-muted)",
                      border: `1px solid ${active ? "var(--pos-accent)" : "var(--pos-border)"}`,
                    }}
                  >
                    {p.label}
                    <span className="block text-[10px] font-mono opacity-70">{p.min}px</span>
                  </button>
                );
              })}
            </div>
            <div
              className="rounded-xl border overflow-hidden"
              style={{
                width: "min(100%, var(--pos-product-min))",
                background: "var(--pos-product-card)",
                borderColor: "var(--pos-product-border)",
              }}
            >
              <div className="flex items-center justify-center" style={{ aspectRatio: "4/3", background: "var(--pos-thumb)" }}>
                <Package style={{ width: "var(--pos-product-icon)", height: "var(--pos-product-icon)", color: "var(--pos-thumb-icon)" }} />
              </div>
              <div style={{ padding: "var(--pos-product-pad)" }}>
                <p className="font-semibold leading-tight truncate" style={{ color: "var(--pos-product-title)", fontSize: "var(--pos-product-title-size)" }}>
                  SAMPLE PRODUCT
                </p>
                <p className="mt-0.5" style={{ color: "var(--pos-product-sub)", fontSize: "var(--pos-product-sub-size)" }}>Default</p>
                <p className="font-bold mt-0.5" style={{ color: "var(--pos-product-price)", fontSize: "var(--pos-product-price-size)" }}>
                  LKR 645
                </p>
              </div>
            </div>
          </div>
          <div className="rounded-2xl border p-5 space-y-3" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
            <h3 className="text-white font-bold text-base mb-1">Thermal receipt theme</h3>
            <p className="text-[11px]" style={{color:"var(--pos-muted)"}}>
              Light = black on white (real thermal printers). Dark = white on navy (digital / browser print).
            </p>
            <div className="grid grid-cols-2 gap-2">
              {([
                { value: "light" as const, label: "Light" },
                { value: "dark" as const, label: "Dark" },
              ]).map((opt) => {
                const active = (receiptSettings.receiptTheme ?? "light") === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => void setReceiptTheme(opt.value)}
                    className="h-10 rounded-xl text-sm font-bold transition-all"
                    style={{
                      background: active ? (opt.value === "dark" ? "#0f172a" : "#fff") : "var(--pos-input)",
                      color: active ? (opt.value === "dark" ? "#f8fafc" : "#0f172a") : "var(--pos-muted)",
                      border: active ? "2px solid var(--pos-accent)" : "1px solid var(--pos-border)",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="rounded-2xl border p-5 space-y-4" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-white font-bold text-base mb-1">POS colors</h3>
                <p className="text-[11px]" style={{color:"var(--pos-muted)"}}>
                  Customize buttons, product cards, and prices on this terminal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPosColors({ ...POS_COLOR_DEFAULTS });
                  toast.success("POS colors reset");
                }}
                className="px-3 h-8 rounded-lg text-xs font-bold shrink-0"
                style={{ background: "var(--pos-input)", color: "var(--pos-muted)", border: "1px solid var(--pos-border)" }}
              >
                Reset
              </button>
            </div>
            <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: "var(--pos-muted)" }}>Buttons</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {([
                { key: "accent" as const, label: "Primary / buttons", hint: "Main action buttons" },
                { key: "accent2" as const, label: "Primary gradient end", hint: "Second color in gradients" },
                { key: "success" as const, label: "Success / cash", hint: "Confirm & cash buttons" },
                { key: "success2" as const, label: "Success gradient end", hint: "Cash button gradient" },
              ]).map((row) => (
                <label key={row.key} className="flex items-center gap-3 rounded-xl border px-3 py-2.5" style={{ borderColor: "var(--pos-border)", background: "var(--pos-input)" }}>
                  <input
                    type="color"
                    value={posColors[row.key]}
                    onChange={(e) => setPosColors({ [row.key]: e.target.value })}
                    className="h-10 w-10 rounded-lg cursor-pointer border-0 bg-transparent shrink-0"
                    aria-label={row.label}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-white">{row.label}</span>
                    <span className="block text-[11px]" style={{ color: "var(--pos-muted)" }}>{row.hint}</span>
                    <span className="block text-[10px] font-mono mt-0.5" style={{ color: "var(--pos-text-soft)" }}>{posColors[row.key]}</span>
                  </span>
                </label>
              ))}
            </div>
            <p className="text-[11px] font-bold uppercase tracking-wide pt-1" style={{ color: "var(--pos-muted)" }}>Product cards</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {([
                {
                  key: "cardBg" as const,
                  label: "Card background",
                  hint: "Product tile surface",
                  auto: resolvePosUiMode(receiptSettings.receiptTheme) === "dark" ? "#162338" : "#ffffff",
                },
                {
                  key: "cardTitle" as const,
                  label: "Product name",
                  hint: "Title text on card",
                  auto: resolvePosUiMode(receiptSettings.receiptTheme) === "dark" ? "#ffffff" : "#0f172a",
                },
                {
                  key: "cardSub" as const,
                  label: "Variant / subtitle",
                  hint: "Default / size line",
                  auto: resolvePosUiMode(receiptSettings.receiptTheme) === "dark" ? "#8eabcf" : "#475569",
                },
                {
                  key: "cardBorder" as const,
                  label: "Card border",
                  hint: "Idle border color",
                  auto: resolvePosUiMode(receiptSettings.receiptTheme) === "dark" ? "#1e3356" : "#e2e8f0",
                },
                {
                  key: "price" as const,
                  label: "Price on card",
                  hint: "Also checkout totals (dark auto = white)",
                  auto: resolvePosUiMode(receiptSettings.receiptTheme) === "dark" ? "#ffffff" : posColors.accent,
                },
              ]).map((row) => (
                <label key={row.key} className="flex items-center gap-3 rounded-xl border px-3 py-2.5" style={{ borderColor: "var(--pos-border)", background: "var(--pos-input)" }}>
                  <input
                    type="color"
                    value={posColors[row.key] || row.auto}
                    onChange={(e) => setPosColors({ [row.key]: e.target.value })}
                    className="h-10 w-10 rounded-lg cursor-pointer border-0 bg-transparent shrink-0"
                    aria-label={row.label}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-white">{row.label}</span>
                    <span className="block text-[11px]" style={{ color: "var(--pos-muted)" }}>{row.hint}</span>
                    <span className="block text-[10px] font-mono mt-0.5" style={{ color: "var(--pos-text-soft)" }}>
                      {posColors[row.key] || "auto"}
                    </span>
                  </span>
                  {posColors[row.key] ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setPosColors({ [row.key]: "" });
                      }}
                      className="px-2.5 h-8 rounded-lg text-[11px] font-bold shrink-0"
                      style={{ background: "var(--pos-panel)", color: "var(--pos-muted)", border: "1px solid var(--pos-border)" }}
                    >
                      Auto
                    </button>
                  ) : null}
                </label>
              ))}
            </div>
            <div className="rounded-xl border overflow-hidden w-44" style={{ background: "var(--pos-product-card)", borderColor: "var(--pos-product-border)" }}>
              <div className="h-20 flex items-center justify-center" style={{ background: "var(--pos-thumb)" }}>
                <Package className="h-8 w-8" style={{ color: "var(--pos-thumb-icon)" }} />
              </div>
              <div className="p-2">
                <p className="text-sm font-semibold leading-tight truncate" style={{ color: "var(--pos-product-title)" }}>SAMPLE PRODUCT</p>
                <p className="text-xs mt-0.5" style={{ color: "var(--pos-product-sub)" }}>Default</p>
                <p className="text-base font-bold mt-0.5" style={{ color: "var(--pos-product-price)" }}>LKR 645</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="px-3 h-9 rounded-xl text-xs font-bold text-white inline-flex items-center" style={{ background: "var(--pos-accent)" }}>Primary</span>
              <span className="px-3 h-9 rounded-xl text-xs font-bold text-white inline-flex items-center" style={{ background: "var(--pos-accent-grad)" }}>Gradient</span>
              <span className="px-3 h-9 rounded-xl text-xs font-bold text-white inline-flex items-center" style={{ background: "var(--pos-success)" }}>Success</span>
            </div>
          </div>
          {/* Inventory admin */}
          <div className="rounded-2xl border p-5 space-y-3" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
            <h3 className="text-white font-bold text-base mb-1">Inventory (Admin)</h3>
            <div className="flex items-center gap-3 py-2">
              <div className="h-9 w-9 rounded-lg flex items-center justify-center" style={{background: allowNegativeStock ? "var(--pos-warn-bg)" : "rgba(var(--pos-accent-rgb),0.15)"}}>
                <AlertTriangle className="h-4 w-4" style={{color: allowNegativeStock ? "var(--pos-warn-soft)" : "var(--pos-accent)"}}/>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-white text-sm font-semibold">Allow negative stock</p>
                <p className="text-[11px]" style={{color:"var(--pos-muted)"}}>
                  Sell when stock is 0 — inventory can go minus. Admin setting.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !allowNegativeStock;
                  const prev = allowNegativeStock;
                  writePosAllowNegativeStock(next);
                  setAllowNegativeStock(next);
                  void api.put("/tenants/pos-settings", { allowNegativeStock: next })
                    .then(() => toast.success(next ? "Negative stock ON — out-of-stock sales allowed" : "Negative stock OFF — out-of-stock blocked"))
                    .catch((e: unknown) => {
                      writePosAllowNegativeStock(prev);
                      setAllowNegativeStock(prev);
                      toast.error((e as Error).message ?? "Admin permission required to change this setting");
                    });
                }}
                className="px-3 h-8 rounded-lg text-xs font-bold shrink-0"
                style={{background: allowNegativeStock ? "var(--pos-warn)" : "var(--pos-input)", color: allowNegativeStock ? "#fff" : "var(--pos-muted)"}}
              >
                {allowNegativeStock ? "ON" : "OFF"}
              </button>
            </div>
          </div>
          {/* Tax Rate */}
          <div className="rounded-2xl border p-5" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
            <div className="flex items-center gap-3 mb-4">
              <div className="h-10 w-10 rounded-xl flex items-center justify-center" style={{background:"rgba(var(--pos-accent-rgb),0.15)"}}><Receipt className="h-5 w-5" style={{color:"var(--pos-accent)"}}/></div>
              <div className="flex-1">
                <h3 className="text-white font-bold text-base">Tax Rate</h3>
                <p className="text-xs mt-0.5" style={{color:"var(--pos-muted)"}}>
                  {taxRate > 0
                    ? `Tax is ON — ${taxRate}% added to every sale from this POS setting`
                    : "Tax is OFF — no tax added to sales (set a rate below to enable)"}
                </p>
              </div>
              <span className="text-xs font-bold px-3 py-1 rounded-full shrink-0" style={{
                background: taxRate > 0 ? "rgba(16,185,129,0.15)" : "rgba(107,114,128,0.2)",
                color: taxRate > 0 ? "var(--pos-success)" : "#9ca3af",
              }}>
                {taxRate > 0 ? `${taxRate}% Active` : "Tax Off"}
              </span>
            </div>
            <p className="text-[11px] mb-3 leading-relaxed" style={{color:"var(--pos-muted-2)"}}>
              Product tax rates are ignored at POS checkout. Only this setting controls tax on bills.
            </p>
            <div className="flex items-center gap-3">
              <input key={`pos-tax-${taxRate}`} type="number" min="0" max="100" step="0.01" defaultValue={taxRate} onBlur={e=>applyPosTax(parseFloat(e.target.value)||0)} className="w-28 h-10 px-3 rounded-xl text-white text-center text-sm font-bold outline-none" style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}/>
              <span className="text-white font-bold text-lg">%</span>
              <div className="flex gap-2 ml-2">{[0,5,10,15].map(v=>(<button key={v} onClick={()=>applyPosTax(v)} className="px-3 h-8 rounded-lg text-xs font-bold transition-all" style={{background:taxRate===v?"var(--pos-accent)":"var(--pos-input)",color:taxRate===v?"#fff":"var(--pos-muted)"}}>{v===0?"Off":`${v}%`}</button>))}</div>
            </div>
          </div>
          {/* PIN Security — per-user, switch cashiers without re-login */}
          <div className="rounded-2xl border p-5 space-y-4" style={{background:"var(--pos-card)",borderColor:"var(--pos-border)"}}>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl flex items-center justify-center" style={{background:"rgba(var(--pos-accent-rgb),0.15)"}}><Lock className="h-5 w-5" style={{color:"var(--pos-accent)"}}/></div>
              <div>
                <h3 className="text-white font-bold text-base">Your cashier PIN</h3>
                <p className="text-xs mt-0.5" style={{color:"var(--pos-muted)"}}>
                  {pinIsSet
                    ? "Each cashier sets their own 4-digit PIN. Lock (F12) → next cashier enters their PIN → bills go to them."
                    : "Set a 4-digit PIN so you can unlock POS and take over sales without logging in again."}
                </p>
              </div>
              {pinIsSet&&<span className="ml-auto text-xs font-bold px-3 py-1 rounded-full" style={{background:"rgba(16,185,129,0.15)",color:"var(--pos-success)"}}>Active</span>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1.5" style={{color:"var(--pos-muted)"}}>{pinIsSet?"New PIN":"Create PIN"} (4 digits)</label>
                <input type="password" maxLength={4} inputMode="numeric" value={settingNewPin} onChange={e=>setSettingNewPin(e.target.value.replace(/\D/g,"").slice(0,4))} placeholder="••••" className="w-full h-10 px-4 rounded-xl text-white text-center text-lg tracking-widest outline-none" style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}/>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1.5" style={{color:"var(--pos-muted)"}}>Confirm PIN</label>
                <input type="password" maxLength={4} inputMode="numeric" value={settingConfirmPin} onChange={e=>setSettingConfirmPin(e.target.value.replace(/\D/g,"").slice(0,4))} placeholder="••••" className="w-full h-10 px-4 rounded-xl text-white text-center text-lg tracking-widest outline-none" style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}/>
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={async () => {
                  if (settingNewPin.length !== 4) { toast.error("PIN must be 4 digits"); return; }
                  if (settingNewPin !== settingConfirmPin) { toast.error("PINs do not match"); return; }
                  try {
                    await api.post("/pos/pin/set", { pin: settingNewPin });
                    localStorage.removeItem("pos_pin");
                    setHasServerPin(true);
                    setSettingNewPin("");
                    setSettingConfirmPin("");
                    toast.success("PIN saved — lock with F12; other cashiers unlock with their own PIN");
                  } catch (e: unknown) {
                    toast.error((e as Error).message || "Failed to save PIN");
                  }
                }}
                className="px-5 h-10 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90"
                style={{background:"var(--pos-accent)"}}
              >
                {pinIsSet ? "Update PIN" : "Save PIN"}
              </button>
              {pinIsSet && (
                <button
                  onClick={async () => {
                    try {
                      await api.delete("/pos/pin");
                      setHasServerPin(false);
                      setSettingNewPin("");
                      setSettingConfirmPin("");
                      toast.success("PIN removed");
                    } catch (e: unknown) {
                      toast.error((e as Error).message || "Failed to remove PIN");
                    }
                  }}
                  className="px-5 h-10 rounded-xl text-sm font-semibold border transition-all hover:bg-white/10"
                  style={{borderColor:"#ef4444",color:"#ef4444"}}
                >
                  Remove PIN
                </button>
              )}
              <button
                onClick={lockCashier}
                className="px-5 h-10 rounded-xl text-sm font-semibold border transition-all hover:bg-white/10 ml-auto"
                style={{borderColor:"var(--pos-border)",color:"var(--pos-muted)"}}
              >
                <Lock className="h-3.5 w-3.5 inline mr-1.5"/>Lock / Switch
              </button>
            </div>
          </div>
          {/* Quick links */}
          <div className="grid grid-cols-2 gap-3">
            {([
              { icon: Monitor, title: "Customer Display", displayLink: true, path: "" },
              ...(!posOnly ? [
                { icon: Tag, title: "Discounts & Promotions", path: "/promotions" },
                { icon: BarChart2, title: "Sales Reports", path: "/reports/sales" },
                { icon: Settings, title: "System Settings", path: "/settings" },
              ] as const : []),
              { icon: RefreshCw, title: "Reload Products", onClick: loadProducts, path: "" },
            ] as { icon: React.ElementType; title: string; path: string; displayLink?: boolean; onClick?: () => void }[]).map((item, i) => (
              item.displayLink
                ? <a key={i} href={getCustomerDisplayUrl()} target={CUSTOMER_DISPLAY_WINDOW_NAME} rel="noopener noreferrer" onClick={handleOpenCustomerDisplay} className="flex items-center gap-3 p-4 rounded-xl border transition-all hover:bg-white/5" style={{ background: "var(--pos-card)", borderColor: "var(--pos-border)" }}><item.icon className="h-5 w-5 shrink-0" style={{ color: "var(--pos-accent)" }} /><span className="text-white text-sm font-semibold">{item.title}</span><ExternalLink className="h-3.5 w-3.5 ml-auto" style={{ color: "var(--pos-muted-2)" }} /></a>
                : item.path
                  ? <a key={i} href={item.path} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-4 rounded-xl border transition-all hover:bg-white/5" style={{ background: "var(--pos-card)", borderColor: "var(--pos-border)" }}><item.icon className="h-5 w-5 shrink-0" style={{ color: "var(--pos-accent)" }} /><span className="text-white text-sm font-semibold">{item.title}</span><ExternalLink className="h-3.5 w-3.5 ml-auto" style={{ color: "var(--pos-muted-2)" }} /></a>
                  : <button key={i} onClick={item.onClick} className="flex items-center gap-3 p-4 rounded-xl border transition-all hover:bg-white/5 text-left" style={{ background: "var(--pos-card)", borderColor: "var(--pos-border)" }}><item.icon className="h-5 w-5 shrink-0" style={{ color: "var(--pos-accent)" }} /><span className="text-white text-sm font-semibold">{item.title}</span></button>
            ))}
          </div>
        </div>
      );
    }

    // DISCOUNTS & PROMOTIONS
    if (nav === "discounts") {
      return (
        <PosPromotionsPanel
          cartSubtotal={subtotal()}
          canManage={adminBypass}
          onBack={() => setActiveNav("products")}
          onApplyCoupon={(code, discountAmt) => {
            onCouponChange(code, discountAmt);
            setCheckoutOpen(true);
            setActiveNav("products");
          }}
        />
      );
    }

    // SALES REPORT
    if (nav === "reports") {
      return (
        <PosSalesReportPanel
          viewAll={viewAllSales}
          onBack={() => setActiveNav("products")}
          onOpenSale={(id) => void reprintSale(id)}
        />
      );
    }

    return null;
  };

  if (!posOpen) return null;

  const posUiMode = resolvePosUiMode(receiptSettings.receiptTheme);
  const isPosLight = posUiMode === "light";

  return (
    <AnimatePresence>
      <motion.div key="pos" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:0.15}}
        className={cn(
          "pos-shell fixed inset-0 z-[100] flex flex-col overflow-hidden",
          isPosLight ? "pos-light" : "pos-dark",
          `pos-layout-${posLayout}`,
          posLayoutUi.flat && "pos-flat",
          posLayoutUi.scanFirst && "pos-scan-first",
          scanFlash && "ring-4 ring-inset ring-green-500/70",
          touchMode && "pos-touch-mode",
        )}
        data-pos-layout={posLayout}
        style={{
          ...posUiCssVars(posUiMode, posColors),
          ...(posLayoutUi.flat ? posExpressCssVars(posUiMode, posColors) : {}),
          ...posProductCardSizeVars(productCardSize),
          background: "var(--pos-bg)",
          color: "var(--pos-text)",
          fontSize: touchMode ? "15px" : undefined,
        }}>

        {addPopup && (
          <PosQuantityPopup
            productName={addPopup.productName}
            variantName={variantDisplayLabel(addPopup.selected, profile)}
            maxQty={allowNegativeStock
              ? Math.max(9999, addPopup.selected.stock)
              : Math.max(isPosWeightedProduct(addPopup.selected) ? 0.001 : 1, addPopup.selected.stock)}
            unitPrice={addPopup.selected.unitPrice}
            mrp={addPopup.selected.mrp}
            purchasePrices={addPopup.selected.purchasePrices}
            variants={addPopup.variants.length > 1 ? addPopup.variants : undefined}
            allowNegativeStock={allowNegativeStock}
            productKind={addPopup.selected.productKind}
            unit={addPopup.selected.unit}
            allowDecimalSelling={addPopup.selected.allowDecimalSelling}
            touchMode={touchMode}
            onCancel={() => setAddPopup(null)}
            onConfirm={({ qty, unitPrice, variant }) => {
              const base =
                (variant
                  ? addPopup.variants.find((v) => v.variantId === variant.variantId)
                  : null) ?? addPopup.selected;
              setAddPopup(null);
              commitAddProduct(base, qty, {
                unitPrice: unitPrice > 0 ? unitPrice : base.unitPrice,
                keepSearchFocus: true,
              });
            }}
          />
        )}

        {/* SHIFT GATE — opening cash required */}
        {posOpen && !pinLocked && !shiftReady && !showCashClose && (
          <PosShiftGate onShiftReady={markShiftReady} onClose={closePos} cashierName={activeCashier?.name} />
        )}

        {showCashClose && (
          <PosCashClose
            onClosed={handleCashClosed}
            onCancel={() => setShowCashClose(false)}
          />
        )}

        {showTransferFunds && (
          <PosTransferFundsModal
            onClose={() => setShowTransferFunds(false)}
          />
        )}

        {showWalletDeposit && customer?.id && (
          <PosWalletDepositModal
            customerId={customer.id}
            customerName={customer.name}
            walletBalance={customer.walletBalance ?? 0}
            onClose={() => setShowWalletDeposit(false)}
            onDone={({ walletBalance }) => {
              if (walletBalance != null) setCustomer({ ...customer, walletBalance });
              void loadCustomerInsight(customer.id);
            }}
          />
        )}

        {showPriceCheck && <PosPriceCheckModal onClose={() => setShowPriceCheck(false)} />}
        {POS_POPUP_NAVS.has(activeNav) && (() => {
          const nav = navItems.find((n) => n.id === activeNav);
          const title =
            activeNav === "orders" ? (viewAllSales ? "Today's sales" : "Counter sales today")
            : activeNav === "reports" ? (viewAllSales ? "Sales report" : "My sales report")
            : activeNav === "quick-grn" ? "Quick GRN"
            : activeNav === "discounts" ? "Discounts & promotions"
            : activeNav === "vouchers" ? "Gift vouchers"
            : activeNav === "warranty" ? "Warranty claim"
            : activeNav === "settings" ? "POS settings"
            : nav?.label ?? "POS";
          return (
            <PosNavPopup title={title} icon={nav?.icon} size={activeNav === "vouchers" || activeNav === "settings" || activeNav === "discounts" ? "md" : "lg"} onClose={() => setActiveNav("products")}>
              {renderCenter(activeNav)}
            </PosNavPopup>
          );
        })()}
        {showQuickExpense && (
          <PosQuickExpensePanel
            onBack={() => setShowQuickExpense(false)}
            onSaved={() => void loadTodayStats()}
          />
        )}

        {showCashIn && (
          <PosCashInModal
            onClose={() => setShowCashIn(false)}
            onDone={() => void loadTodayStats()}
          />
        )}

        {/* PIN LOCK SCREEN */}
        {pinLocked&&(
          <div className="fixed inset-0 z-[150] flex flex-col items-center justify-center gap-8" style={{background:"var(--pos-pin-bg)"}}>
            <div className="flex flex-col items-center gap-2">
              <div className="h-16 w-16 rounded-2xl flex items-center justify-center mb-1" data-pos-on-accent="" style={{background:"var(--pos-accent-grad)"}}><Lock className="h-8 w-8 text-white"/></div>
              <h2 className="font-bold text-2xl" style={{color:"var(--pos-text)"}}>Switch cashier</h2>
              <p className="text-sm text-center max-w-xs" style={{color:"var(--pos-muted)"}}>
                Enter your 4-digit PIN — bills will be assigned to you (no re-login)
              </p>
            </div>
            <div className="flex gap-4 mb-2">
              {[0,1,2,3].map(i=>(
                <div key={i} className="h-4 w-4 rounded-full transition-all duration-150" style={{background:pinEntry.length>i?(pinError?"#ef4444":"var(--pos-accent)"):"var(--pos-border)",transform:pinError&&pinEntry.length===0?"translateX(0)":"none"}}/>
              ))}
            </div>
            {pinError&&<p className="text-sm font-semibold -mt-4" style={{color:"#ef4444"}}>Incorrect PIN. Try again.</p>}
            {pinBusy&&<Loader2 className="h-5 w-5 animate-spin -mt-2" style={{color:"var(--pos-accent)"}}/>}
            <div className="grid gap-3" style={{gridTemplateColumns:"repeat(3,80px)"}}>
              {[1,2,3,4,5,6,7,8,9].map(n=>(
                <button
                  key={n}
                  disabled={pinBusy}
                  onClick={()=>void handlePinEntry(String(n))}
                  className="h-20 rounded-2xl text-2xl font-bold transition-all active:scale-95 disabled:opacity-50"
                  style={{
                    background: "var(--pos-card)",
                    border: "1px solid var(--pos-border)",
                    color: "var(--pos-text)",
                    boxShadow: isPosLight ? "0 1px 2px rgba(15,23,42,0.06)" : undefined,
                  }}
                >
                  {n}
                </button>
              ))}
              <button
                disabled={pinBusy}
                onClick={()=>void handlePinEntry("DEL")}
                className="h-20 rounded-2xl text-sm font-bold transition-all active:scale-95 flex items-center justify-center disabled:opacity-50"
                style={{ background: "var(--pos-card)", border: "1px solid var(--pos-border)", color: "#ef4444", boxShadow: isPosLight ? "0 1px 2px rgba(15,23,42,0.06)" : undefined }}
              >
                <Delete className="h-6 w-6"/>
              </button>
              <button
                disabled={pinBusy}
                onClick={()=>void handlePinEntry("0")}
                className="h-20 rounded-2xl text-2xl font-bold transition-all active:scale-95 disabled:opacity-50"
                style={{
                  background: "var(--pos-card)",
                  border: "1px solid var(--pos-border)",
                  color: "var(--pos-text)",
                  boxShadow: isPosLight ? "0 1px 2px rgba(15,23,42,0.06)" : undefined,
                }}
              >
                0
              </button>
              <button
                onClick={closePos}
                className="h-20 rounded-2xl text-xs font-semibold transition-all active:scale-95"
                style={{ background: "var(--pos-card)", border: "1px solid var(--pos-border)", color: "var(--pos-muted)", boxShadow: isPosLight ? "0 1px 2px rgba(15,23,42,0.06)" : undefined }}
              >
                Exit
              </button>
            </div>
            <p className="text-xs" style={{color:"var(--pos-muted-2)"}}>Terminal login: {user?.name??"Admin"}</p>
          </div>
        )}

        {/* TOP BAR */}
        <div className="pos-topbar flex h-12 items-center gap-3 px-4 shrink-0 border-b min-w-0" style={{background:"var(--pos-panel)",borderColor:"var(--pos-border)"}}>
          <div className="flex items-center gap-2.5 shrink-0">
            <button onClick={closePos} title="Exit POS" className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"><Menu className="h-4 w-4 text-white/60"/></button>
            <button
              type="button"
              onClick={toggleSidebar}
              title={sidebarHidden ? "Show sidebar" : "Hide sidebar"}
              className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
              style={{ color: "var(--pos-muted)" }}
            >
              {sidebarHidden ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
            <p className="pos-tb-label text-[10px] leading-none font-semibold tracking-wide" style={{color:"var(--pos-muted)"}}>POS Terminal</p>
          </div>
          <div className="pos-topbar-search flex-1 relative mx-2 max-w-xl" style={{ minWidth: "14rem" }}>
            <Scan className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4" style={{color:"var(--pos-muted)"}}/>
            <input
              ref={searchRef}
              value={search}
              onChange={e=>setSearch(e.target.value)}
              onFocus={()=>{ if (pinLocked) { searchRef.current?.blur(); return; } setActiveNav("products"); }}
              readOnly={pinLocked}
              tabIndex={pinLocked ? -1 : 0}
              placeholder="Scan barcode · search name / SKU / category..." aria-label="Scan barcode or search name / SKU / category"
              className="pos-input w-full pl-9 pr-16 h-9 text-sm rounded-xl outline-none"
              style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)",color:"var(--pos-text)"}}
            />
            <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono rounded px-1.5 py-0.5" style={{background:"var(--pos-kbd)",color:"var(--pos-muted)"}}>F2</kbd>
          </div>
          <div className="pos-topbar-actions flex items-center gap-2 shrink-0">
            {([
              { id: "hold-bill" as const, label: "Hold Bill", key: "F3", icon: PauseCircle, onClick: () => { if (items.length > 0) { handleHoldBill(); } else toast.info("Cart is empty"); } },
              { id: "held-bills" as const, label: "Held Bills", key: "F8", icon: PauseCircle, onClick: () => openHeldBillsPopup() },
              { id: "reload" as const, label: "Reload", key: "L", icon: Smartphone, onClick: () => openReloadPopup() },
              { id: "customer" as const, label: customer ? customer.name : "Walk-In Customer", key: "F4", icon: Users, onClick: () => openCartCustomerDropdown() },
            ]).map((btn) => {
              const active =
                (btn.id === "customer" && !!customer) ||
                (btn.id === "reload" && showReload);
              const uiMode = isPosLight ? "light" : "dark";
              return (
              <button
                key={btn.id}
                onClick={btn.onClick}
                className={cn("flex items-center gap-1.5 px-3 h-8 rounded-xl text-xs font-medium transition-all hover:opacity-90", btn.id === "customer" && "max-w-[180px]")}
                aria-label={btn.label}
                style={posToolbarBtnStyle(btn.id, uiMode, active)}
                title={btn.id === "customer" ? (customer ? `${workspace.customerLabel}: ${customer.name}` : "Walk-In Customer") : btn.id === "reload" ? "Reload / Recharge (L)" : undefined}
              >
                <btn.icon className="h-3.5 w-3.5 shrink-0"/>{btn.id === "customer" ? <span className="truncate">{btn.label}</span> : <span className="pos-tb-label">{btn.label}</span>}{btn.key&&<span className="pos-tb-key text-[10px] font-mono opacity-70 ml-0.5 shrink-0">{btn.key}</span>}
              </button>
            );})}
          </div>
          <div className="pos-topbar-status flex items-center gap-2 ml-auto shrink-0">
            {(() => {
              const isDarkUi = !isPosLight;
              return (
                <button
                  type="button"
                  onClick={() => void setReceiptTheme(isDarkUi ? "light" : "dark")}
                  title={isDarkUi ? "Switch POS to Light mode" : "Switch POS to Dark mode"}
                  className="flex items-center gap-1.5 px-2.5 h-7 rounded-xl text-xs font-semibold transition-all hover:opacity-90"
                  style={{
                    background: isDarkUi ? "rgba(15,23,42,0.9)" : "#334155",
                    color: "#ffffff",
                    border: isDarkUi ? "1px solid #475569" : "1px solid #1E293B",
                    boxShadow: isPosLight ? "var(--pos-shadow)" : undefined,
                  }}
                >
                  {isDarkUi ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                  <span className="pos-tb-label">{isDarkUi ? "Dark" : "Light"}</span>
                </button>
              );
            })()}
            <div
              className="flex items-center gap-1.5 px-2.5 h-7 rounded-full text-xs font-semibold"
              style={{
                background: isPosLight ? "var(--pos-success-2)" : "#065f46",
                color: "#ffffff",
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: isPosLight ? "#ffffff" : "#4ade80" }} />
              <span className="pos-tb-label">Online</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav("settings")}
              title={taxRate > 0 ? `Tax ${taxRate}% from POS settings` : "Tax disabled in POS settings"}
              className="flex items-center gap-1 px-2.5 h-7 rounded-xl text-xs font-semibold hover:opacity-90"
              style={{
                background: taxRate > 0
                  ? (isPosLight ? "var(--pos-accent)" : "var(--pos-accent)")
                  : (isPosLight ? "#475569" : "#334155"),
                color: "#ffffff",
              }}
            >
              <Receipt className="h-3.5 w-3.5"/>
              {taxRate > 0 ? `Tax ${taxRate}%` : "No Tax"}
            </button>
            {serverHeldBills.length>0&&(
              <button
                onClick={openHeldBillsPopup}
                className="flex items-center gap-1 px-2.5 h-7 rounded-xl text-xs font-semibold"
                style={{
                  background: "#c026d3",
                  color: "#ffffff",
                }}
              >
                <PauseCircle className="h-3.5 w-3.5"/>{serverHeldBills.length} Held
              </button>
            )}
            <a
              href={getCustomerDisplayUrl()}
              target={CUSTOMER_DISPLAY_WINDOW_NAME}
              rel="noopener noreferrer"
              onClick={handleOpenCustomerDisplay}
              title="Open customer-facing display on second screen"
              className="flex items-center gap-1 px-2.5 h-7 rounded-xl text-xs font-semibold transition-all hover:opacity-90 no-underline"
              style={{
                background: isPosLight ? "#6D28D9" : "#7c3aed",
                color: "#ffffff",
              }}
            >
              <Monitor className="h-3.5 w-3.5"/><span className="pos-tb-label">Customer Screen</span>
            </a>
            <div className="flex items-center gap-2 pl-2 border-l" style={{borderColor:"var(--pos-border)"}}>
              <div className="h-8 w-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0" style={{background:"var(--pos-accent-grad)"}}>{(activeCashier?.name ?? user?.name)?.[0]??"A"}</div>
              <div className="pos-tb-user">
                <p className="text-xs font-semibold leading-tight" style={{ color: "var(--pos-text)" }}>{activeCashier?.name ?? user?.name ?? "Admin"}</p>
                <p className="text-[10px] leading-none" style={{color:"var(--pos-muted)"}}>
                  {activeCashier ? "Active cashier" : formatUserRole(user?.role)}
                </p>
              </div>
            </div>
          </div>
        </div>

        <PosRetailFeatureBar
          posLayout={posLayout}
          lightUi={isPosLight}
          items={navItems.filter((n) => !RETAIL_FEATURE_BAR_SKIP.has(n.id))}
          activeNav={showReload ? "reload" : activeNav}
          cartCount={itemCount()}
          heldCount={serverHeldBills.length}
          onNavigate={handlePosNav}
        />

        {/* MAIN — same feature surface for every posLayout (see pos-layout-contract.ts) */}
        <PosLayoutShell>
          {/* SIDEBAR */}
          {!sidebarHidden ? (
          <div className="pos-sidebar-panel w-44 flex flex-col shrink-0 border-r" style={{background:"var(--pos-panel)",borderColor:"var(--pos-border)"}}>
            <div className="flex items-center justify-between px-2 pt-2 pb-1 shrink-0">
              <span className="text-[10px] font-semibold uppercase tracking-wide px-1" style={{ color: "var(--pos-muted-2)" }}>Menu</span>
              <button
                type="button"
                onClick={toggleSidebar}
                title="Hide sidebar"
                className="p-1 rounded-lg hover:bg-white/10 transition-colors"
                style={{ color: "var(--pos-muted)" }}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
            <nav className="pos-sidebar-nav flex-1 min-h-0 py-1 overflow-y-auto">
              {navItems.map((item, navIdx)=>{
                if (item.id === "demo-product") return null;
                if (item.id === "quick-product") {
                  const demoItem = navItems.find((n) => n.id === "demo-product");
                  return (
                    <React.Fragment key="product-create-nav">
                      <button
                        type="button"
                        onClick={() => openQuickProductPopup()}
                        title="New Product (Q)"
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 text-base font-medium transition-all relative"
                        style={{
                          color: showQuickProduct ? "var(--pos-accent)" : "var(--pos-muted)",
                          background: showQuickProduct ? "rgba(var(--pos-accent-rgb),0.15)" : "transparent",
                        }}
                      >
                        {showQuickProduct && <div className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full" style={{ background: "var(--pos-accent)" }} />}
                        <PackagePlus className="h-4 w-4 shrink-0" style={{ color: showQuickProduct ? "var(--pos-accent)" : "var(--pos-muted)" }} />
                        New Product
                        <span className="ml-auto text-[9px] opacity-40 font-mono">Q</span>
                      </button>
                      {demoItem && (
                        <button
                          type="button"
                          onClick={() => openDemoProductPopup()}
                          title="Demo Product (Y)"
                          className="w-full flex items-center gap-2.5 px-3 py-2.5 text-base font-medium transition-all relative"
                          style={{
                            color: showDemoProduct ? "var(--pos-success-2)" : "var(--pos-muted)",
                            background: showDemoProduct ? "rgba(16,185,129,0.15)" : "transparent",
                          }}
                        >
                          {showDemoProduct && <div className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full" style={{ background: "var(--pos-success)" }} />}
                          <Sparkles className="h-4 w-4 shrink-0" style={{ color: showDemoProduct ? "var(--pos-success)" : "var(--pos-muted)" }} />
                          Demo Product
                          <span className="ml-auto text-[9px] opacity-40 font-mono">Y</span>
                        </button>
                      )}
                    </React.Fragment>
                  );
                }
                const active=activeNav===item.id || (item.id === "reload" && showReload);
                const shortcutIdx = navItems.filter((n) => n.id !== "demo-product").findIndex((n) => n.id === item.id);
                return (
                  <button key={item.id} onClick={() => handlePosNav(item.id)} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-base font-medium transition-all relative" style={{color:active?"var(--pos-accent)":"var(--pos-muted)",background:active?"rgba(var(--pos-accent-rgb),0.15)":"transparent"}}>
                    {active&&<div className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full" style={{background:"var(--pos-accent)"}}/>}
                    <item.icon className="h-4 w-4 shrink-0" style={{color:active?"var(--pos-accent)":"var(--pos-muted)"}}/>
                    {item.label}
                    {item.id==="products"&&itemCount()>0&&<span className="ml-auto text-[10px] font-bold rounded-full px-1.5 py-0.5 leading-none" style={{background:"var(--pos-accent)",color:"#fff"}}>{itemCount()}</span>}
                    {item.id==="hold-bills"&&serverHeldBills.length>0&&<span className="ml-auto text-[10px] font-bold rounded-full px-1.5 py-0.5 leading-none" style={{background:"#c026d3",color:"#fff"}}>{serverHeldBills.length}</span>}
                    {item.id==="reload"&&<span className="ml-auto text-[9px] opacity-40 font-mono">L</span>}
                    {shortcutIdx>=0&&shortcutIdx<9&&item.id!=="reload"&&!(item.id==="products"&&itemCount()>0)&&!(item.id==="hold-bills"&&serverHeldBills.length>0)&&<span className="ml-auto text-[9px] opacity-40 font-mono">Alt+{shortcutIdx+1}</span>}
                  </button>
                );
              })}
            </nav>
            <div className="pos-sidebar-sales mx-2 mb-2 p-3 rounded-xl overflow-hidden shrink-0 border" style={{background:"var(--pos-sales-bg)",borderColor:isPosLight?"var(--pos-border)":"transparent"}}>
              <p className="text-[10px] font-semibold uppercase tracking-wide mb-1" style={{color:"var(--pos-sales-muted)"}}>Today Sales</p>
              <p className="font-bold text-lg leading-tight" style={{color:"var(--pos-sales-fg)"}}>LKR {formatNumber(todayStats.sales)}</p>
              <div className="mt-1.5 space-y-0.5 text-[10px]" style={{color:"var(--pos-sales-muted)"}}>
                <p>{todayStats.orders} Total Orders · {todayStats.items} Daily Items</p>
                {todayStats.byCounter.map((counter) => (
                  <p key={counter.code}>
                    {counter.name} · {counter.orders} Orders · LKR {formatNumber(counter.amount)}
                  </p>
                ))}
              </div>
            </div>
            <button onClick={() => setShowPriceCheck(true)} className="flex items-center gap-2 mx-2 mb-1 px-3 py-2 rounded-xl text-xs font-medium transition-all hover:bg-white/10" style={{background:isPosLight?"var(--pos-input)":"rgba(255,255,255,0.05)",color:"var(--pos-muted)"}}>
              <Scan className="h-3.5 w-3.5"/>Price check
            </button>
            <button onClick={() => { void openDrawerNoSale(); }} className="flex items-center gap-2 mx-2 mb-1 px-3 py-2 rounded-xl text-xs font-medium transition-all hover:bg-white/10" style={{background:isPosLight?"var(--pos-input)":"rgba(255,255,255,0.05)",color:"var(--pos-muted)"}}>
              <Banknote className="h-3.5 w-3.5"/>No sale (open drawer)
            </button>
            <button onClick={() => { void lockCashier(); }} className="flex items-center gap-2 mx-2 mb-2 px-3 py-2 rounded-xl text-xs font-medium transition-all hover:bg-white/10" style={{background:isPosLight?"var(--pos-input)":"rgba(255,255,255,0.05)",color:"var(--pos-muted)"}}>
              <Lock className="h-3.5 w-3.5"/>Lock Screen<span className="ml-auto text-[10px] opacity-50 font-mono">F12</span>
            </button>
          </div>
          ) : (
          <div className="pos-sidebar-panel w-9 flex flex-col items-center shrink-0 border-r py-2 gap-2" style={{background:"var(--pos-panel)",borderColor:"var(--pos-border)"}}>
            <button
              type="button"
              onClick={toggleSidebar}
              title="Show sidebar"
              className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
              style={{ color: "var(--pos-muted)" }}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={lockCashier}
              title="Lock Screen (F12)"
              className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
              style={{ color: "var(--pos-muted)" }}
            >
              <Lock className="h-3.5 w-3.5" />
            </button>
          </div>
          )}

          {/* CENTER  dynamic content */}
          <PosLayoutCenterPanel>{renderCenter(POS_POPUP_NAVS.has(activeNav) ? "products" : activeNav)}</PosLayoutCenterPanel>

          {/* CART PANEL */}
          <PosCartPanel
            posLayout={posLayout}
            cartWidth={cartWidth}
            lightUi={isPosLight}
            itemCount={itemCount()}
            items={items}
            selectedCartIdx={selectedCartIdx}
            editingCartQtyIdx={editingCartQtyIdx}
            editingCartQtyRaw={editingCartQtyRaw}
            customerLabel={workspace.customerLabel}
            customer={customer}
            cartCustomerOpen={cartCustomerOpen}
            customerSearch={customerSearch}
            customerLoading={customerLoading}
            customers={customers}
            focusedCustomerIdx={focusedCustomerIdx}
            cartShowNewCust={cartShowNewCust}
            cartCustomerDropdownRef={cartCustomerDropdownRef}
            cartCustomerSearchRef={cartCustomerSearchRef}
            checkoutLoading={checkoutLoading}
            pendingDiscountApproval={pendingDiscountApproval}
            adminBypass={adminBypass}
            discountEditType={discountEditType}
            discountInput={discountInput}
            discount={discount}
            discountType={discountType}
            cartDiscountAmt={cartDiscountAmt}
            itemDiscountTotal={itemDiscountTotal}
            tierDiscountAmt={tierDiscountAmt}
            couponDiscount={payState.couponDiscount}
            couponCode={payState.couponCode}
            loyaltyDiscountAmt={loyaltyDiscountAmt}
            totalSavings={totalSavings}
            taxRate={taxRate}
            totalAmt={totalAmt}
            subtotalWithItems={subtotal() + itemDiscountTotal}
            taxAmount={taxAmount()}
            discountInputRef={discountInputRef}
            resize={{
              onPointerDown: onCartResizeStart,
              onPointerMove: onCartResizeMove,
              onPointerUp: onCartResizeEnd,
              onPointerCancel: onCartResizeEnd,
            }}
            onClearCart={() => {
              clearCart();
              setSelectedCartIdx(-1);
              setCheckoutOpen(false);
              setLastAddedVariantId(undefined);
              setThankYouSale(null);
            }}
            onSelectLine={setSelectedCartIdx}
            onUpdateQty={updateQuantity}
            onRemoveLine={(variantId, idx) => {
              removeItem(variantId);
              if (selectedCartIdx === idx) setSelectedCartIdx(-1);
            }}
            onEditQtyStart={(idx, raw) => {
              setEditingCartQtyIdx(idx);
              setEditingCartQtyRaw(raw);
            }}
            onEditQtyRawChange={setEditingCartQtyRaw}
            onEditQtyEnd={() => setEditingCartQtyIdx(null)}
            onToggleCustomerDropdown={() => {
              if (cartCustomerOpen) {
                setCartCustomerOpen(false);
                setCustomerSearch("");
                setCartShowNewCust(false);
                setCustomers([]);
              } else {
                openCartCustomerDropdown();
              }
            }}
            onCustomerSearchChange={setCustomerSearch}
            onFocusedCustomerIdxChange={setFocusedCustomerIdx}
            onSelectWalkIn={() => {
              setCustomer(null);
              setCustomerInsight(null);
              setPreviewCustomerId(null);
              setCartCustomerOpen(false);
              closeRegisterCustomer();
              setCustomerSearch("");
              setCustomers([]);
              toast.info("Walk-in customer");
            }}
            onSelectCustomer={applyCustomer}
            onRemoveCustomer={() => {
              setCustomer(null);
              setCustomerInsight(null);
              setPreviewCustomerId(null);
              toast.info("Customer removed from bill");
            }}
            onRegisterCustomer={openRegisterCustomer}
            onRegisterFromEmpty={() => {
              setCartShowNewCust(true);
              if (/^\d+$/.test(customerSearch.trim())) setNewCustPhone(customerSearch.trim());
            }}
            onDiscountEditTypeChange={setDiscountEditType}
            onDiscountInputChange={setDiscountInput}
            onApplyDiscount={() => void applyCartDiscount()}
            onPayCash={() => void handleCheckout("CASH")}
            onOpenCheckout={() => {
              setActivePayment("CASH");
              setCheckoutOpen(true);
            }}
            onHoldBill={() => {
              if (items.length > 0) void handleHoldBill();
              else toast.info("Cart is empty");
            }}
            onOpenHeldBills={openHeldBillsPopup}
            onOpenOrders={() => handlePosNav("orders")}
            onOpenReload={openReloadPopup}
          />
        </PosLayoutShell>

        {checkoutOpen && (
              <div className="fixed inset-0 z-[115] flex items-center justify-center p-2 sm:p-4" style={{background:"rgba(0,0,0,0.72)"}} onClick={() => !checkoutLoading && setCheckoutOpen(false)}>
              <div
                className={cn(
                  "pos-checkout w-full max-h-[96vh] overflow-hidden rounded-2xl shadow-2xl flex flex-col",
                  posLayoutUi.checkoutWide ? "max-w-[min(96vw,1200px)]" : "max-w-5xl",
                  posLayoutUi.retailUi && "pos-checkout-retail",
                )}
                data-pos-layout={posLayout}
                style={{background:"var(--pos-panel)", boxShadow: "0 25px 50px rgba(0,0,0,0.35)"}}
                onClick={e=>e.stopPropagation()}
              >
                <div className="flex items-center justify-between px-5 py-3.5 shrink-0 border-b" style={{ borderColor: "var(--pos-border)" }}>
                  <div className="min-w-0">
                    <h2 className="pos-checkout-title font-bold text-base" style={{ color: "var(--pos-text)" }}>Checkout</h2>
                    <p className="text-xs font-semibold mt-0.5" style={{color:"var(--pos-text-soft)"}}>{itemCount()} items · Tax {taxEnabled ? `${taxRate}%` : "off"}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right hidden sm:block">
                      <p className="text-[10px] uppercase tracking-wide font-bold" style={{color:"var(--pos-text-soft)"}}>Pay</p>
                      <p className="pos-checkout-pay-total text-lg font-bold tabular-nums leading-none" data-pos-price="" style={{color:"var(--pos-price)"}}>LKR {formatNumber(totalAmt)}</p>
                    </div>
                    <button type="button" disabled={checkoutLoading} onClick={() => setCheckoutOpen(false)} className="p-1.5 rounded-lg hover:bg-white/10">
                      <X className="h-4 w-4" style={{color:"var(--pos-muted)"}}/>
                    </button>
                  </div>
                </div>
              <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
                {/* Left: bill + options */}
                <div className={cn("pos-checkout-bill lg:w-[42%] lg:max-w-md lg:overflow-y-auto shrink-0 flex flex-col lg:pr-1", posLayoutUi.checkoutWide && "lg:w-1/2 lg:max-w-none")} style={{ background: isPosLight ? "var(--pos-elevated)" : "transparent" }}>
                <div className="px-4 py-3 space-y-2">
                  <div className="rounded-xl border px-3 py-2.5 space-y-1.5" style={{ background: "var(--pos-input)", borderColor: "var(--pos-border)" }}>
                  <div className="flex justify-between text-sm" style={{color:"var(--pos-text-soft)"}}><span>Items</span><span style={{ color: "var(--pos-text)" }}>LKR {formatNumber(subtotal() + itemDiscountTotal)}</span></div>
                  {itemDiscountTotal>0.001&&<div className="flex justify-between text-sm" style={{color:"var(--pos-success-soft)"}}><span>Item discounts</span><span>−LKR {formatNumber(itemDiscountTotal)}</span></div>}
                  {cartDiscountAmt>0&&<div className="flex justify-between text-sm font-semibold" style={{color:"var(--pos-success-soft)"}}><span>Discount{discountType==="percentage"&&discount>0?` (${discount}%)`:discountType==="fixed"&&discount>0?` (LKR ${formatNumber(discount)})`:""}</span><span>−LKR {formatNumber(cartDiscountAmt)}</span></div>}
                  {tierDiscountAmt>0&&<div className="flex justify-between text-sm" style={{color:"var(--pos-success-soft)"}}><span>Tier discount</span><span>−LKR {formatNumber(tierDiscountAmt)}</span></div>}
                  {payState.couponDiscount>0&&<div className="flex justify-between text-sm" style={{color:"var(--pos-success-soft)"}}><span>Coupon{payState.couponCode?` (${payState.couponCode})`:""}</span><span>−LKR {formatNumber(payState.couponDiscount)}</span></div>}
                  {loyaltyDiscountAmt>0&&<div className="flex justify-between text-sm" style={{color:"var(--pos-success-soft)"}}><span>Loyalty</span><span>−LKR {formatNumber(loyaltyDiscountAmt)}</span></div>}
                  {totalSavings>0.001&&<div className="flex justify-between text-xs font-bold" style={{color:"var(--pos-success)"}}><span>Total saved</span><span>LKR {formatNumber(totalSavings)}</span></div>}
                  <div className="flex justify-between text-sm" style={{color: taxEnabled ? "var(--pos-muted)" : "var(--pos-muted-2)"}}>
                    <span>{taxEnabled ? `Tax (${taxRate}%)` : "Tax (off)"}</span>
                    <span>LKR {formatNumber(taxAmount())}</span>
                  </div>
                  {qrSplitFee && qrSplitFee.fee > 0 && (
                    <div className="space-y-0.5 text-xs tabular-nums" data-testid="qr-fee-split" style={{color:"var(--pos-warn-soft)"}}>
                      <div className="flex justify-between"><span>QR received (gross)</span><span>LKR {formatNumber(qrSplitFee.amount)}</span></div>
                      <div className="flex justify-between"><span>QR fee deducted by bank</span><span>−LKR {formatNumber(qrSplitFee.fee)}</span></div>
                      <div className="flex justify-between font-semibold"><span>QR net received</span><span>LKR {formatNumber(qrSplitFee.netAmount)}</span></div>
                    </div>
                  )}
                  <div className="flex justify-between text-xl font-bold text-white pt-1 sm:hidden"><span>Pay</span><span style={{color:"var(--pos-price)"}}>LKR {formatNumber(totalAmt)}</span></div>
                  </div>

                  {/* Checkout discount — % or fixed LKR */}
                  <div className="pt-2 rounded-xl border px-3 py-2.5 space-y-2" style={{ background: "var(--pos-input)", borderColor: discount > 0 ? "rgba(16,185,129,0.4)" : "var(--pos-border)" }}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Tag className="h-3.5 w-3.5 shrink-0" style={{ color: discount > 0 ? "var(--pos-success)" : "var(--pos-accent)" }} />
                        <p className="text-sm font-semibold text-white">Discount</p>
                      </div>
                      {cartDiscountAmt > 0 && !pendingDiscountApproval && (
                        <span className="text-[11px] font-bold tabular-nums shrink-0" style={{ color: "var(--pos-success-soft)" }}>
                          −LKR {formatNumber(cartDiscountAmt)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="flex shrink-0 rounded-lg p-0.5 gap-0.5" style={{ background: "var(--pos-panel)", border: "1px solid var(--pos-border)" }}>
                        <button
                          type="button"
                          disabled={!!pendingDiscountApproval}
                          onClick={() => setDiscountEditType("percentage")}
                          className="h-8 px-2.5 rounded-md text-xs font-bold transition-all"
                          style={{
                            background: discountEditType === "percentage" ? "var(--pos-accent)" : (isPosLight ? "#334155" : "transparent"),
                            color: "#ffffff",
                          }}
                        >
                          %
                        </button>
                        <button
                          type="button"
                          disabled={!!pendingDiscountApproval}
                          onClick={() => setDiscountEditType("fixed")}
                          className="h-8 px-2.5 rounded-md text-xs font-bold transition-all"
                          style={{
                            background: discountEditType === "fixed" ? "var(--pos-accent)" : (isPosLight ? "#334155" : "transparent"),
                            color: "#ffffff",
                          }}
                        >
                          LKR
                        </button>
                      </div>
                      <input
                        ref={discountInputRef}
                        type="number"
                        min="0"
                        max={discountEditType === "percentage" ? 100 : undefined}
                        step="0.01"
                        value={discountInput}
                        onChange={(e) => setDiscountInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void applyCartDiscount();
                          }
                        }}
                        placeholder={
                          pendingDiscountApproval
                            ? (pendingDiscountApproval.type === "percentage"
                              ? `${pendingDiscountApproval.value}% pending`
                              : `LKR ${pendingDiscountApproval.value} pending`)
                            : discount > 0
                              ? (discountType === "percentage" ? `${discount}%` : `LKR ${discount}`)
                              : (discountEditType === "percentage" ? "0 %" : "0.00")
                        }
                        disabled={!!pendingDiscountApproval}
                        className="flex-1 h-9 rounded-lg px-3 text-sm text-white outline-none disabled:opacity-60 tabular-nums"
                        style={{
                          background: "var(--pos-panel)",
                          border: `1px solid ${pendingDiscountApproval ? "var(--pos-warn)" : discount > 0 ? "var(--pos-success)" : "var(--pos-border)"}`,
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => void applyCartDiscount()}
                        disabled={!!pendingDiscountApproval}
                        className="px-3 h-9 rounded-lg text-xs font-bold text-white transition-all hover:opacity-90 disabled:opacity-50 shrink-0"
                        style={{ background: "var(--pos-accent)" }}
                      >
                        {pendingDiscountApproval ? "Pending" : "Apply"}
                      </button>
                    </div>
                    {pendingDiscountApproval && (
                      <p className="text-[10px] flex items-center gap-1" style={{ color: "var(--pos-warn-soft)" }}>
                        <Clock className="h-3 w-3 shrink-0" />
                        {pendingDiscountApproval.type === "percentage"
                          ? `${pendingDiscountApproval.value}%`
                          : `LKR ${formatNumber(pendingDiscountApproval.value)}`}{" "}
                        awaiting manager approval
                      </p>
                    )}
                    {!adminBypass && !pendingDiscountApproval && (
                      <p className="text-[10px]" style={{ color: "var(--pos-muted)" }}>
                        Over {DISCOUNT_APPROVAL_THRESHOLD_PCT}% of subtotal needs manager approval
                      </p>
                    )}
                  </div>

                  <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="rounded-xl px-3 py-2 space-y-2 border" style={{ background: "var(--pos-input)", borderColor: "var(--pos-border)" }}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white">Tax</p>
                          <p className="text-[10px]" style={{ color: "var(--pos-muted)" }}>
                            {taxEnabled ? `${taxRate}% on bill` : "Off"}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={taxEnabled}
                          onClick={() => setCheckoutTaxEnabled(!taxEnabled)}
                          className="relative h-7 w-12 shrink-0 rounded-full transition-colors"
                          style={{ background: taxEnabled ? "var(--pos-accent)" : "var(--pos-toggle-off)" }}
                        >
                          <span className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${taxEnabled ? "translate-x-5" : ""}`} />
                        </button>
                      </div>
                      {taxEnabled && (
                        <div className="flex flex-wrap gap-1">
                          {[5, 8, 10, 12, 15, 18].map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => { writePosSavedTaxRate(r); setTaxRate(r); }}
                              className="rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors"
                              style={{
                                background: taxRate === r ? "var(--pos-accent)" : "var(--pos-panel)",
                                color: taxRate === r ? "#fff" : "var(--pos-muted)",
                              }}
                            >
                              {r}%
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="rounded-xl px-3 py-2 flex items-center justify-between gap-2 border" style={{ background: "var(--pos-input)", borderColor: "var(--pos-border)" }}>
                      <div className="min-w-0 flex items-center gap-2">
                        <MessageCircle className="h-4 w-4 shrink-0" style={{ color: waBillEnabled ? "var(--pos-success)" : "var(--pos-muted)" }} />
                        <div>
                          <p className="text-sm font-semibold text-white">WhatsApp</p>
                          <p className="text-[10px]" style={{ color: "var(--pos-muted)" }}>
                            {waBillEnabled ? "Auto send after sale" : "Off"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={waBillEnabled}
                        onClick={() => setCheckoutWaBillEnabled(!waBillEnabled)}
                        className="relative h-7 w-12 shrink-0 rounded-full transition-colors"
                        style={{ background: waBillEnabled ? "var(--pos-success)" : "var(--pos-toggle-off)" }}
                      >
                        <span className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${waBillEnabled ? "translate-x-5" : ""}`} />
                      </button>
                    </div>
                  </div>
                </div>
                <PosPaymentPanel
                  totalAmt={totalAmt}
                  subtotal={subtotal()}
                  customerWallet={customer?.walletBalance}
                  customerCreditLimit={customer?.creditLimit}
                  customerCreditBalance={customer?.outstandingBalance}
                  customerTier={customer?.membershipTier}
                  activePayment={activePayment}
                  payNowAmount={partialPayAmount || (activePayment === "CASH" ? numpad : "")}
                  onPayNowAmountChange={(v) => {
                    setPartialPayAmount(v);
                    if (activePayment === "CASH" || activePayment === "CUSTOMER_CREDIT") setNumpad(v);
                  }}
                  state={payState}
                  onStateChange={patchPayState}
                  onCouponChange={onCouponChange}
                  couponInputRef={couponInputRef}
                  partialPayInputRef={partialPayInputRef}
                  bankAccounts={bankAccounts}
                />
                {showLoyalty && customer && (
                  <div className="px-3 py-2 shrink-0">
                    <label className="text-[10px] font-semibold uppercase tracking-wide block mb-1.5" style={{ color: "var(--pos-muted)" }}>
                      Redeem loyalty points ({customer.loyaltyPoints} available · LKR 0.10/pt)
                    </label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        min={0}
                        max={customer.loyaltyPoints}
                        value={loyaltyPointsToRedeem || ""}
                        onChange={(e) => {
                          const pts = Math.min(customer.loyaltyPoints, Math.max(0, parseInt(e.target.value, 10) || 0));
                          setLoyaltyPoints(pts);
                        }}
                        placeholder="0"
                        className="h-8 text-xs text-white flex-1"
                        style={{ background: "var(--pos-input)", borderColor: "transparent" }}
                      />
                      <button
                        type="button"
                        onClick={() => setLoyaltyPoints(Math.min(customer.loyaltyPoints, Math.floor(amountBeforeLoyalty / 0.1)))}
                        className="px-2.5 h-8 rounded-lg text-[10px] font-bold text-white whitespace-nowrap"
                        style={{ background: "var(--pos-input)" }}
                      >
                        Max
                      </button>
                    </div>
                  </div>
                )}
                </div>

                {/* Right: methods + keypad + confirm */}
                <div className="flex-1 flex flex-col min-w-0 lg:overflow-y-auto lg:border-l" style={{ borderColor: "var(--pos-border)", background: isPosLight ? "var(--pos-panel)" : "var(--pos-elevated)" }}>
                <div className="pos-checkout-methods shrink-0 px-3 py-2.5">
                  <div className="pos-checkout-methods-grid flex gap-1.5 flex-wrap w-full min-w-0">
                  {PAY_METHODS.map(({value,label,icon:Icon}, idx)=>{
                    const active = activePayment === value;
                    return (
                    <button
                      key={value}
                      type="button"
                      title={`${label} (${idx + 1})`}
                      onClick={()=>{
                        setActivePayment(value);
                        if (value === "CUSTOMER_CREDIT") {
                          setNumpad("");
                          setPartialPayAmount("");
                        }
                      }}
                      {...(active ? { "data-pos-on-accent": "" } : {})}
                      className={cn(
                        "pos-checkout-method-btn flex-1 min-w-[4.5rem] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] sm:text-xs font-bold transition-all hover:opacity-95",
                        "pos-cta",
                        touchMode ? "py-2.5" : "py-2",
                        active && "pos-checkout-method-btn-active",
                      )}
                      style={{
                        background: active ? "var(--pos-accent)" : (isPosLight ? "#334155" : "var(--pos-input)"),
                        color: "#ffffff",
                      }}
                    >
                      <Icon
                        className={touchMode ? "h-5 w-5" : "h-4 w-4"}
                        strokeWidth={2.4}
                        style={{ color: "#ffffff", stroke: "currentColor" }}
                      />
                      <span style={{ color: "#ffffff" }}>{label}</span>
                      <span className="text-[9px] font-mono opacity-80" style={{ color: "#ffffff" }}>
                        {idx + 1}
                      </span>
                    </button>
                    );
                  })}
                  </div>
                </div>
                {activePayment==="GIFT_VOUCHER"&&(
                  <input
                    ref={giftVoucherInputRef}
                    value={giftVoucherCode}
                    onChange={(e)=>setGiftVoucherCode(e.target.value.toUpperCase())}
                    placeholder="Gift voucher code"
                    className="mx-3 mt-2 w-[calc(100%-1.5rem)] h-9 px-3 rounded-xl text-sm text-white outline-none font-mono"
                    style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}
                  />
                )}
                {activePayment==="CHEQUE"&&(
                  <input
                    ref={chequeInputRef}
                    value={chequeNumber}
                    onChange={(e)=>setChequeNumber(e.target.value)}
                    placeholder="Cheque number"
                    className="mx-3 mt-2 w-[calc(100%-1.5rem)] h-9 px-3 rounded-xl text-sm text-white outline-none font-mono"
                    style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}
                  />
                )}
                {activePayment==="CARD"&&(
                  <div className="mx-3 mt-2 space-y-1">
                    <label className="text-[10px] font-semibold uppercase tracking-wide block" style={{color:"var(--pos-muted)"}}>
                      Card last 4 digits <span style={{color:"var(--pos-warn-soft)"}}>*</span>
                    </label>
                    <input
                      ref={cardLast4Ref}
                      data-pos-field="card-last4"
                      value={cardLast4}
                      onChange={(e)=>setCardLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                      inputMode="numeric"
                      maxLength={4}
                      required
                      aria-required="true"
                      aria-label="Card last 4 digits"
                      aria-invalid={cardLast4.length > 0 && !isValidCardLast4(cardLast4)}
                      autoComplete="off"
                      placeholder="••••"
                      className="w-full h-11 px-3 rounded-xl text-center text-xl text-white outline-none font-mono tracking-[0.35em]"
                      style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}
                      onKeyDown={(e)=>{
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleCheckout();
                        }
                      }}
                    />
                  </div>
                )}
                {(activePayment==="BANK_TRANSFER"||activePayment==="QR")&&(
                  <div className="mx-3 mt-2 space-y-1">
                    <label className="text-[10px] font-semibold uppercase tracking-wide block" style={{color:"var(--pos-muted)"}}>
                      {activePayment === "QR" ? "QR paid into bank account" : "Transfer received in bank account"}
                    </label>
                    <select
                      value={payBankAccountId}
                      onChange={(e)=>{ setPayBankAccountId(e.target.value); setPayQrCodeId(""); }}
                      aria-label={activePayment === "QR" ? "Bank account that receives the QR payment" : "Bank account that received the transfer"}
                      className="w-full h-11 px-3 rounded-xl text-sm text-white outline-none"
                      style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}
                    >
                      <option value="">
                        {bankAccounts.length ? "Select bank account…" : "No bank accounts — add in Accounting"}
                      </option>
                      {bankAccounts.map((b)=>(
                        <option key={b.id} value={b.id}>
                          {b.name}{b.bankName ? ` · ${b.bankName}` : ""}{b.code ? ` (${b.code})` : ""}
                        </option>
                      ))}
                    </select>
                    {activePayment === "QR" && (
                      <PosQrPayment
                        amount={qrBillAmount}
                        feeSettings={qrFeeSettings}
                        bankAccountId={payBankAccountId}
                        qrCodeId={payQrCodeId}
                        onSelect={({ qrCodeId, bankAccountId }) => { setPayQrCodeId(qrCodeId); setPayBankAccountId(bankAccountId); }}
                        onDisplayChange={setQrDisplay}
                      />
                    )}
                  </div>
                )}
                {helpers.length > 0 && (
                  <div className="flex items-center gap-2 px-3 pt-2">
                    <UserCheck className="h-4 w-4 shrink-0" style={{color:"var(--pos-muted)"}}/>
                    <select
                      value={helperEmployeeId || ""}
                      onChange={(e)=>setHelperEmployeeId(e.target.value)}
                      className="flex-1 h-8 px-2 rounded-lg text-xs text-white outline-none"
                      style={{background:"var(--pos-input)",border:"1px solid var(--pos-border)"}}
                    >
                      <option value="">No helper / floor staff</option>
                      {helpers.map((h)=>(
                        <option key={h.id} value={h.id}>{h.firstName} {h.lastName}{h.commissionRate ? ` (${h.commissionRate}%)` : ""}</option>
                      ))}
                    </select>
                  </div>
                )}
                {activePayment === "CASH" && (
                  <div ref={cashPanelRef} className="px-4 py-3 flex-1 flex flex-col min-h-0">
                    <div className="flex items-center justify-between mb-2 gap-2">
                      <span className="text-base font-bold" style={{color:"var(--pos-text)"}}>
                        {payState.allowPartial && (customer?.creditLimit ?? 0) > 0
                          ? "Paying now (LKR)"
                          : "Cash Received (LKR)"}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-mono font-semibold" style={{ color: "var(--pos-text-soft)" }}>F9</span>
                        <button type="button" onClick={()=>{setNumpad("");setPartialPayAmount("");}} className="p-1 rounded-lg hover:bg-white/10" aria-label="Clear amount"><X className="h-4 w-4" style={{color:"var(--pos-muted)"}}/></button>
                      </div>
                    </div>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={numpad}
                      onChange={(e) => {
                        const v = e.target.value.replace(/[^\d.]/g, "");
                        const parts = v.split(".");
                        const clean = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : v;
                        setNumpad(clean);
                        if (activePayment === "CASH" && payState.allowPartial) setPartialPayAmount(clean);
                      }}
                      placeholder="Type amount…"
                      className="h-12 rounded-xl px-4 mb-2 font-bold text-2xl font-mono outline-none w-full"
                      style={{
                        background: "rgba(16,185,129,0.12)",
                        color: "var(--pos-success-soft)",
                        border: activePayment === "CASH" && !(parseFloat(numpad) > 0) ? "1px solid rgba(239,68,68,0.55)" : "1px solid var(--pos-border)",
                      }}
                    />
                    {activePayment === "CASH" && !(parseFloat(numpad) > 0) && (
                      <p className="text-[10px] mb-2 px-1 font-semibold" style={{ color: "#f87171" }}>
                        Enter cash received before confirming
                      </p>
                    )}
                    {activePayment === "CASH" && payState.allowPartial && numpad && parseFloat(numpad) > 0 && parseFloat(numpad) + 0.01 < totalAmt && (customer?.creditLimit ?? 0) > 0 && (
                      <div className="flex justify-between text-xs mb-2 px-1">
                        <span style={{color:"var(--pos-muted)"}}>Balance on credit</span>
                        <span className="font-bold tabular-nums" style={{ color: "var(--pos-change)" }}>LKR {formatNumber(totalAmt - parseFloat(numpad))}</span>
                      </div>
                    )}
                    <div className="pos-checkout-keypad grid gap-1.5 flex-1 content-start" style={{ gridTemplateColumns: "1fr 1fr 1fr 1fr" }}>
                      {CASH_KEYPAD_ROWS.map((row,ri)=>row.map((k,ki)=>{
                        const isQuick = k.startsWith("Q");
                        const isDel = k === "DEL";
                        return (
                          <button
                            key={`${ri}-${ki}`}
                            type="button"
                            onClick={() => isQuick ? setQuickCash(quickCashAmounts[Number(k.slice(1))] ?? 0) : handleNumpad(k)}
                            className={cn(
                              "pos-checkout-key h-11 rounded-lg text-sm font-bold transition-all active:scale-[0.98] flex items-center justify-center",
                              isDel && "pos-checkout-key-del",
                              isQuick && "pos-checkout-key-quick",
                            )}
                            style={{
                              background: isQuick
                                ? (isPosLight ? "#475569" : "var(--pos-border)")
                                : isDel
                                  ? (isPosLight ? "#dc2626" : "rgba(239,68,68,0.18)")
                                  : (isPosLight ? "#334155" : "var(--pos-input)"),
                              color: isDel && !isPosLight ? "#f87171" : "#ffffff",
                            }}
                          >
                            {isDel ? <Delete className="h-4 w-4" strokeWidth={2.25} /> : isQuick ? <QuickCashLabel index={Number(k.slice(1))} amount={quickCashAmounts[Number(k.slice(1))] ?? 0} /> : k}
                          </button>
                        );
                      }))}
                    </div>
                  </div>
                )}
                {activePayment === "CUSTOMER_CREDIT" && (
                  <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 flex flex-col gap-3">
                    <p className="text-sm font-bold text-center" style={{ color: "var(--pos-text)" }}>Customer Credit / Wallet</p>
                    {customer ? (
                      <div className="rounded-xl p-3 space-y-2" style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)" }}>
                        <p className="text-xs font-semibold text-center" style={{ color: "var(--pos-text-soft)" }}>{customer.name}</p>
                        <div className="flex justify-between text-xs">
                          <span style={{ color: "var(--pos-muted)" }}>Available wallet</span>
                          <span className="font-bold tabular-nums" style={{ color: "var(--pos-success-soft)" }}>LKR {formatNumber(customer.walletBalance ?? 0)}</span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span style={{ color: "var(--pos-muted)" }}>Outstanding credit</span>
                          <span className="font-bold tabular-nums" style={{ color: "var(--pos-warn-soft)" }}>LKR {formatNumber(customer.outstandingBalance ?? 0)}</span>
                        </div>
                        <p className="text-[10px] text-center pt-1" style={{ color: "var(--pos-muted)" }}>
                          Wallet funds are applied first; only the remaining amount uses available customer credit.
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-center" style={{ color: "var(--pos-warn-soft)" }}>Select a customer to use Credit / Wallet.</p>
                    )}
                    {(() => {
                      const paidNow = Math.min(Math.max(parseFloat(numpad) || 0, 0), totalAmt);
                      const onAccount = Math.max(0, totalAmt - paidNow);
                      return (
                        <p className="text-xs text-center" style={{ color: "var(--pos-muted)" }}>
                          {paidNow > 0
                            ? <>Cash now LKR {formatNumber(paidNow)} · Charge <span className="font-bold">LKR {formatNumber(onAccount)}</span> to this account</>
                            : <>Charge LKR {formatNumber(totalAmt)} to this account</>}
                        </p>
                      );
                    })()}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold" style={{ color: "var(--pos-text)" }}>Paid now in cash (optional)</span>
                      <button type="button" onClick={() => { setNumpad(""); setPartialPayAmount(""); }} className="p-1 rounded-lg hover:bg-white/10" aria-label="Clear amount"><X className="h-4 w-4" style={{ color: "var(--pos-muted)" }} /></button>
                    </div>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={numpad}
                      onChange={(e) => {
                        const v = e.target.value.replace(/[^\d.]/g, "");
                        const parts = v.split(".");
                        const clean = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : v;
                        setNumpad(clean);
                        setPartialPayAmount(clean);
                      }}
                      placeholder="0.00 — whole bill on account"
                      className="h-11 rounded-xl px-4 font-bold text-xl font-mono outline-none w-full"
                      style={{ background: "rgba(16,185,129,0.12)", color: "var(--pos-success-soft)", border: "1px solid var(--pos-border)" }}
                    />
                    <div className="pos-checkout-keypad grid gap-1.5" style={{ gridTemplateColumns: "1fr 1fr 1fr 1fr" }}>
                      {CASH_KEYPAD_ROWS.map((row, ri) => row.map((k, ki) => {
                        const isQuick = k.startsWith("Q");
                        const isDel = k === "DEL";
                        return (
                          <button
                            key={`cr-${ri}-${ki}`}
                            type="button"
                            onClick={() => isQuick ? setQuickCash(quickCashAmounts[Number(k.slice(1))] ?? 0) : handleNumpad(k)}
                            className={cn(
                              "pos-checkout-key h-10 rounded-lg text-sm font-bold transition-all active:scale-[0.98] flex items-center justify-center",
                              isDel && "pos-checkout-key-del",
                              isQuick && "pos-checkout-key-quick",
                            )}
                            style={{
                              background: isQuick
                                ? (isPosLight ? "#475569" : "var(--pos-border)")
                                : isDel
                                  ? (isPosLight ? "#dc2626" : "rgba(239,68,68,0.18)")
                                  : (isPosLight ? "#334155" : "var(--pos-input)"),
                              color: isDel && !isPosLight ? "#f87171" : "#ffffff",
                            }}
                          >
                            {isDel ? <Delete className="h-4 w-4" strokeWidth={2.25} /> : isQuick ? <QuickCashLabel index={Number(k.slice(1))} amount={quickCashAmounts[Number(k.slice(1))] ?? 0} /> : k}
                          </button>
                        );
                      }))}
                    </div>
                  </div>
                )}
                {activePayment!=="CASH"&&activePayment!=="CUSTOMER_CREDIT"&&(
                  <div className="flex-1 px-4 py-6 flex items-center justify-center">
                    <p className="text-sm text-center" style={{color:"var(--pos-muted)"}}>
                      Pay <span className="font-bold text-white">LKR {formatNumber(totalAmt)}</span> via {activePayment.replace(/_/g, " ").toLowerCase()}
                    </p>
                  </div>
                )}
                {numpad&&parseFloat(numpad)>=totalAmt&&activePayment==="CASH"&&(
                  <div className="pos-checkout-change-bar flex justify-between items-center px-4 py-2.5 shrink-0 rounded-xl mx-4 mb-1" style={{ background: "rgba(16,185,129,0.14)", border: "1px solid var(--pos-success)" }}>
                    <span className="text-sm font-bold" style={{ color: "#ffffff" }}>Change</span>
                    <span className="font-bold font-mono text-xl tabular-nums" style={{ color: "#ffffff" }}>LKR {formatNumber(changeAmt)}</span>
                  </div>
                )}
                <div className="pos-checkout-actions flex items-stretch gap-2 p-3 border-t shrink-0 mt-auto" style={{ borderColor: "var(--pos-border)" }}>
                  <button onClick={handleSplitBill} disabled={items.length < 2} className="pos-cta h-11 px-3 rounded-xl text-xs font-bold transition-all hover:opacity-90 disabled:opacity-40 shrink-0 flex items-center justify-center" style={{
                    color: "#ffffff",
                    background: isPosLight ? "#334155" : "var(--pos-input)",
                    border: "1px solid var(--pos-border)",
                    minWidth: "5.25rem",
                  }}>
                    Split Bill
                  </button>
                  <button
                    ref={checkoutConfirmRef}
                    type="button"
                    data-pos-accent=""
                    onClick={() => void handleCheckout()}
                    disabled={checkoutLoading||items.length===0||(activePayment==="CASH"&&!payState.splitMode&&!(parseFloat(numpad)>0))}
                    className="pos-cta flex-1 h-11 min-w-0 rounded-xl flex items-center justify-center gap-2 text-sm font-bold transition-all hover:opacity-90 disabled:opacity-40"
                    style={{ background: "var(--pos-success)", color: "#ffffff", border: "1px solid var(--pos-success-2)" }}
                  >
                    {checkoutLoading ? <Loader2 className="h-5 w-5 animate-spin shrink-0" /> : <Check className="h-5 w-5 shrink-0" strokeWidth={2.5} />}
                    <span className="truncate">Confirm Payment</span>
                    <span className="text-xs font-mono opacity-90 shrink-0 hidden sm:inline">(F9)</span>
                  </button>
                  <button type="button" onClick={handleThermalPrint} className="h-11 w-11 shrink-0 rounded-xl flex items-center justify-center transition-all hover:opacity-90" style={{
                    background: isPosLight ? "#334155" : "var(--pos-input)",
                    color: "#ffffff",
                    border: "1px solid var(--pos-border)",
                  }} title="Print (F10)"><Printer className="h-5 w-5" style={{color: "#ffffff"}} strokeWidth={2.25}/></button>
                </div>
                <p className="px-4 pb-3 text-[10px] text-center shrink-0" style={{ color: "var(--pos-muted)" }}>
                  ← → / Tab method · 1–5 pick · / coupon · L partial · Shift+S split · Ctrl+1 exact · Ctrl+2–4 notes · F9 confirm · Esc close
                </p>
                </div>
              </div>
              </div>
              </div>
            )}

        {thankYouSale && (
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4"
            style={{ background: "rgba(2, 6, 23, 0.82)", backdropFilter: "blur(8px)" }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sale-complete-title"
          >
            <div
              className="w-full max-w-xl overflow-hidden rounded-3xl border shadow-2xl"
              style={{ background: "var(--pos-panel)", borderColor: "rgba(16,185,129,0.45)" }}
            >
              <div className="flex flex-col items-center px-6 pb-5 pt-8 text-center">
                <div
                  className="mb-4 flex h-16 w-16 items-center justify-center rounded-full"
                  style={{ background: "rgba(16,185,129,0.16)" }}
                >
                  <CheckCircle2 className="h-9 w-9" style={{ color: "var(--pos-success)" }} strokeWidth={2.5} />
                </div>
                <h2 id="sale-complete-title" className="text-2xl font-bold" style={{ color: "var(--pos-text)" }}>
                  Payment Complete
                </h2>
                <p className="mt-1 font-mono text-xs" style={{ color: "var(--pos-muted)" }}>
                  {thankYouSale.invoiceNumber}
                </p>
              </div>

              <div className="mx-5 rounded-2xl border px-5 py-6 text-center" style={{
                background: thankYouSale.changeDue > 0 ? "var(--pos-change-bg)" : "rgba(16,185,129,0.1)",
                borderColor: thankYouSale.changeDue > 0 ? "var(--pos-change-border)" : "rgba(16,185,129,0.35)",
              }}>
                <p className="text-sm font-bold uppercase tracking-[0.16em]" style={{
                  color: thankYouSale.changeDue > 0 ? "var(--pos-change)" : "#34d399",
                }}>
                  {thankYouSale.changeDue > 0 ? "Change to Customer" : "No Change Due"}
                </p>
                <p className="mt-2 font-mono text-5xl font-black tabular-nums sm:text-6xl" style={{
                  color: thankYouSale.changeDue > 0 ? "var(--pos-change)" : "#34d399",
                }}>
                  LKR {formatNumber(thankYouSale.changeDue)}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm" style={{ color: "var(--pos-text-soft)" }}>
                  <span>
                    Sale{" "}
                    <span className="font-bold tabular-nums" style={{ color: "var(--pos-text)" }}>
                      LKR {formatNumber(thankYouSale.total)}
                    </span>
                  </span>
                  {thankYouSale.cashTendered != null && thankYouSale.cashTendered > 0 && (
                    <span>
                      Cash{" "}
                      <span className="font-bold tabular-nums" style={{ color: "var(--pos-text)" }}>
                        LKR {formatNumber(thankYouSale.cashTendered)}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              <div className="px-5 pb-6 pt-5 text-center">
                <p className="text-sm font-semibold" style={{ color: "var(--pos-text-soft)" }}>
                  Give the change to the customer, then start the next sale
                </p>
                <Button
                  type="button"
                  variant="success"
                  size="xl"
                  data-testid="next-sale"
                  aria-label="Start next sale (F9)"
                  title="Start next sale (F9)"
                  className="mt-3 min-w-56 text-base font-bold"
                  onClick={dismissSaleComplete}
                >
                  Next Sale
                  <kbd className="ml-2 rounded bg-white/20 px-2 py-0.5 font-mono text-xs">F9</kbd>
                </Button>
                {thankYouSale.saleId && (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      data-testid="copy-bill-message"
                      className="rounded-lg border px-3 py-1.5 text-xs font-semibold hover:bg-white/10"
                      style={{ borderColor: "var(--pos-border)", color: "var(--pos-text-soft)" }}
                      onClick={async () => {
                        try {
                          const r = await api.get<{ message: string }>(`/sales/${thankYouSale.saleId}/bill-message`);
                          if (await copyText(r.data.message)) toast.success("Bill message copied");
                          else toast.error("Could not copy the bill message");
                        } catch (e) { toast.error((e as Error).message ?? "Could not build the bill message"); }
                      }}
                    >
                      Copy bill message
                    </button>
                    <button
                      type="button"
                      data-testid="share-bill-whatsapp"
                      className="rounded-lg border px-3 py-1.5 text-xs font-semibold hover:bg-white/10"
                      style={{ borderColor: "var(--pos-border)", color: "var(--pos-text-soft)" }}
                      onClick={async () => {
                        try {
                          const r = await api.get<{ message: string; phone: string | null }>(`/sales/${thankYouSale.saleId}/bill-message`);
                          window.open(whatsappShareUrl(r.data.phone, r.data.message), "_blank", "noopener");
                        } catch (e) { toast.error((e as Error).message ?? "Could not build the bill message"); }
                      }}
                    >
                      Share on WhatsApp
                    </button>
                  </div>
                )}
                <p className="mt-3 text-xs" style={{ color: "var(--pos-muted)" }}>
                  This screen closes only with Next Sale or F9
                </p>
              </div>
            </div>
          </div>
        )}

        {/* BOTTOM BAR */}
        <div
          className="pos-bottombar flex flex-wrap items-center gap-x-3 gap-y-2 px-3 sm:px-4 py-2 min-h-14 border-t shrink-0 overflow-x-auto"
          style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
            {[{ label: "Shift Sales", value: `LKR ${formatNumber(todayStats.sales)}`, color: "var(--pos-accent)", short: "Sales" }, { label: "Orders", value: String(todayStats.orders), short: "Ord" }, { label: "Items Sold", value: String(todayStats.items), short: "Items" }, { label: "Avg. Bill", value: todayStats.orders > 0 ? `LKR ${formatNumber(todayStats.sales / todayStats.orders)}` : "LKR 0.00", short: "Avg" }].map((s) => (
              <div key={s.label} className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] sm:text-xs font-medium whitespace-nowrap" style={{ color: "var(--pos-muted-2)" }}>
                  <span className="sm:hidden">{s.short}</span>
                  <span className="hidden sm:inline">{s.label}</span>
                </span>
                <span className="text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap" style={{ color: s.color || "var(--pos-text)" }}>{s.value}</span>
              </div>
            ))}
            {drawerCash != null && (
              <div
                className="flex items-center gap-1.5 shrink-0 px-2.5 py-1 rounded-full"
                data-pos-on-accent=""
                style={{
                  background: isPosLight ? "#047857" : "rgba(16,185,129,0.2)",
                  border: isPosLight ? "1px solid #065F46" : "1px solid rgba(16,185,129,0.35)",
                  color: "#ffffff",
                }}
              >
                <Banknote className="h-3.5 w-3.5 shrink-0" style={{ color: "#ffffff" }} strokeWidth={2.25} />
                <span className="text-[10px] sm:text-xs font-medium hidden md:inline" style={{ color: "#ffffff" }}>
                  <span className="lg:hidden">Drawer</span>
                  <span className="hidden lg:inline">In drawer</span>
                </span>
                <span className="text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap" style={{ color: "#ffffff" }}>
                  LKR {formatNumber(drawerCash)}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 ml-auto min-w-0">
            {(() => {
              const scannerActive = isScannerActive(lastScanAt, scanFlash, now);
              const scannerDetail = formatScannerDetail(lastScanAt, now);
              const scannerColor = scannerActive ? "var(--pos-success)" : "var(--pos-muted)";
              return (
                <div className="flex items-center gap-1.5 shrink-0 max-w-[200px] lg:max-w-none" style={{ color: scannerColor }} title={`Barcode Scanner · ${scannerDetail}`}>
                  <div className={cn("h-2 w-2 rounded-full shrink-0", scannerActive && "animate-pulse")} style={{ background: scannerActive ? "#4ade80" : "var(--pos-muted-2)" }} />
                  <Scan className="h-3.5 w-3.5 shrink-0" />
                  <span className="text-xs font-semibold hidden xl:inline whitespace-nowrap">Barcode Scanner</span>
                  <span className="text-[10px] sm:text-xs truncate" style={{ color: "var(--pos-muted)" }}>{scannerDetail}</span>
                </div>
              );
            })()}
            <div className="h-4 w-px shrink-0 hidden md:block" style={{ background: "var(--pos-border)" }} />
            <div className="flex items-center gap-1.5 shrink-0 max-w-[160px] lg:max-w-none" style={{ color: printerStatus.color }} title={`${printerStatus.label} · ${printerStatus.detail}`}>
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span className="text-xs font-semibold hidden lg:inline whitespace-nowrap">{printerStatus.label}</span>
              <span className="text-[10px] sm:text-xs truncate hidden sm:inline" style={{ color: "var(--pos-muted)" }}>{printerStatus.detail}</span>
            </div>
            <div className="h-4 w-px shrink-0 hidden md:block" style={{ background: "var(--pos-border)" }} />
            <div className="text-xs sm:text-sm font-mono font-bold text-white shrink-0 whitespace-nowrap">
              {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true })}
            </div>
            <div className="text-[10px] sm:text-xs shrink-0 whitespace-nowrap hidden md:block" style={{ color: "var(--pos-muted)" }}>
              {now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
            </div>
            <div className="h-4 w-px shrink-0 hidden sm:block" style={{ background: "var(--pos-border)" }} />
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                className="flex items-center gap-1.5 text-xs px-2 sm:px-3 py-1.5 rounded-lg font-semibold transition-all hover:opacity-90"
                style={{
                  background: isFullscreen
                    ? (isPosLight ? "var(--pos-accent)" : "rgba(var(--pos-accent-rgb),0.15)")
                    : (isPosLight ? "#334155" : "var(--pos-input)"),
                  color: isPosLight ? "#ffffff" : (isFullscreen ? "var(--pos-accent)" : "var(--pos-text-secondary)"),
                  border: `1px solid ${isFullscreen
                    ? (isPosLight ? "var(--pos-accent-2)" : "rgba(var(--pos-accent-rgb),0.35)")
                    : (isPosLight ? "#1E293B" : "var(--pos-border)")}`,
                }}
              >
                {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{isFullscreen ? "Exit Full" : "Fullscreen"}</span>
              </button>
              <button
                onClick={handleDayEnd}
                disabled={dayEndLoading}
                title="Day End"
                className="flex items-center gap-1.5 text-xs px-2 sm:px-3 py-1.5 rounded-lg font-semibold transition-all hover:opacity-90 disabled:opacity-50"
                style={{
                  background: isPosLight ? "#DC2626" : "rgba(239,68,68,0.15)",
                  color: isPosLight ? "#ffffff" : "#ef4444",
                  border: `1px solid ${isPosLight ? "#B91C1C" : "rgba(239,68,68,0.3)"}`,
                }}
              >
                {dayEndLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <TrendingUp className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">Day End</span>
              </button>
              <button
                onClick={() => setShowCashIn(true)}
                title="Cash In: add money to the drawer"
                className="flex items-center gap-1.5 text-xs px-2 sm:px-3 py-1.5 rounded-lg font-semibold transition-all hover:opacity-90"
                style={{
                  background: isPosLight ? "#059669" : "rgba(16,185,129,0.15)",
                  color: isPosLight ? "#ffffff" : "#6ee7b7",
                  border: `1px solid ${isPosLight ? "#047857" : "rgba(16,185,129,0.35)"}`,
                }}
              >
                <Wallet className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Cash In</span>
              </button>
              <button
                onClick={() => setShowTransferFunds(true)}
                title="Transfer funds to cashiers"
                className="flex items-center gap-1.5 text-xs px-2 sm:px-3 py-1.5 rounded-lg font-semibold transition-all hover:opacity-90"
                style={{
                  background: isPosLight ? "#4F46E5" : "rgba(var(--pos-accent-rgb),0.15)",
                  color: isPosLight ? "#ffffff" : "#a5b4fc",
                  border: `1px solid ${isPosLight ? "#4338CA" : "rgba(var(--pos-accent-rgb),0.35)"}`,
                }}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Transfer</span>
              </button>
              <button
                onClick={() => setShowCashClose(true)}
                title="Close Shift"
                className="flex items-center gap-1.5 text-xs px-2 sm:px-3 py-1.5 rounded-lg font-semibold transition-all hover:opacity-90"
                style={{
                  background: isPosLight ? "var(--pos-success-2)" : "rgba(16,185,129,0.12)",
                  color: isPosLight ? "#ffffff" : "var(--pos-success)",
                  border: `1px solid ${isPosLight ? "#047857" : "rgba(16,185,129,0.3)"}`,
                }}
              >
                <Banknote className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Close Shift</span>
              </button>
              <button
                onClick={() => setShowShortcuts((s) => !s)}
                title="Shortcuts (F1)"
                className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg hover:bg-white/10 transition-colors"
                style={{ color: isPosLight ? "#ffffff" : "var(--pos-muted-2)", background: isPosLight ? "#475569" : "transparent" }}
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">F1</span>
              </button>
            </div>
          </div>
        </div>


        {/* DAY END MODAL */}
        <AnimatePresence>{showDayEnd&&dayEndSummary&&(
          <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[110] flex items-center justify-center p-4" style={{background:"rgba(0,0,0,0.75)"}}>
            <motion.div initial={{scale:0.9,y:16}} animate={{scale:1,y:0}} exit={{scale:0.9,y:16}} className="rounded-2xl overflow-hidden border shadow-2xl w-full max-w-md" style={{background:"var(--pos-panel)",borderColor:"var(--pos-border)"}}>
              <div className="p-5 text-white text-center" data-pos-on-accent="" style={{background:"var(--pos-accent-grad)",color:"#ffffff"}}>
                <div className="h-12 w-12 rounded-full flex items-center justify-center mx-auto mb-2" style={{background:"rgba(255,255,255,0.2)"}}><TrendingUp className="h-6 w-6"/></div>
                <h2 className="text-base font-bold">Day End Summary</h2>
                <p className="text-xs" style={{color:"rgba(255,255,255,0.75)"}}>{dayEndSummary.date}</p>
              </div>
              <div className="p-4 space-y-2.5 max-h-[70vh] overflow-y-auto">
                {dayEndSummary.cash && (
                  <div className="rounded-xl p-3 mb-1" style={{background:"rgba(16,185,129,0.08)",border:"1px solid rgba(16,185,129,0.25)"}}>
                    <div className="flex items-center gap-2 mb-2">
                      <Banknote className="h-4 w-4" style={{color:"var(--pos-success)"}}/>
                      <p className="text-xs font-bold" style={{color:"var(--pos-success)"}}>Cash Drawer</p>
                      {dayEndSummary.cash.shiftOpen && (
                        <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full" style={{background:"rgba(16,185,129,0.2)",color:"var(--pos-success-soft)"}}>Shift open</span>
                      )}
                    </div>
                    {[
                      dayEndSummary.cash.openingFloat != null && ["Opening balance", dayEndSummary.cash.openingFloat],
                      ["Cash sales (net in drawer)", dayEndSummary.cash.cashSalesNet],
                      dayEndSummary.cash.cashTendered > 0 && ["Cash received (gross)", dayEndSummary.cash.cashTendered],
                      dayEndSummary.cash.changeGiven > 0 && ["Change given", dayEndSummary.cash.changeGiven],
                      dayEndSummary.cash.cashIn > 0 && ["Cash in", dayEndSummary.cash.cashIn],
                      (dayEndSummary.cash.cashExpenses ?? 0) > 0 && ["Cash expenses", dayEndSummary.cash.cashExpenses!],
                      (dayEndSummary.cash.cashSupplierPayments ?? dayEndSummary.cashSupplierPayments ?? 0) > 0 && ["Supplier payments (cash)", dayEndSummary.cash.cashSupplierPayments ?? dayEndSummary.cashSupplierPayments ?? 0],
                      dayEndSummary.cash.cashOut > 0 && ["Total cash out", dayEndSummary.cash.cashOut],
                      dayEndSummary.cash.refunds > 0 && ["Refunds", dayEndSummary.cash.refunds],
                    ].filter(Boolean).map((row) => {
                      const [label, amt] = row as [string, number];
                      return (
                        <div key={label} className="flex justify-between text-xs py-0.5">
                          <span style={{color:"var(--pos-muted)"}}>{label}</span>
                          <span className="font-bold text-white tabular-nums">LKR {formatNumber(amt)}</span>
                        </div>
                      );
                    })}
                    {dayEndSummary.cash.expectedInDrawer != null && (
                      <div className="flex justify-between text-sm font-bold pt-2 mt-2 border-t" style={{borderColor:"rgba(16,185,129,0.2)"}}>
                        <span style={{color:"var(--pos-success)"}}>Expected cash total</span>
                        <span style={{color:"var(--pos-success)"}} className="tabular-nums">LKR {formatNumber(dayEndSummary.cash.expectedInDrawer)}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Day income", val: dayEndSummary.income ?? dayEndSummary.totalRevenue, color: "var(--pos-accent)" },
                    { label: "Day expenses", val: dayEndSummary.expenses ?? 0, color: "var(--pos-warn)" },
                    { label: "Supplier paid", val: dayEndSummary.supplierPayments ?? 0, color: "#ef4444" },
                  ].map((r) => (
                    <div key={r.label} className="rounded-lg p-2.5 text-center" style={{ background: "var(--pos-card)", border: "1px solid var(--pos-border)" }}>
                      <p className="text-[9px] uppercase tracking-wide" style={{ color: "var(--pos-muted)" }}>{r.label}</p>
                      <p className="text-xs font-bold tabular-nums mt-1" style={{ color: r.color }}>LKR {formatNumber(r.val)}</p>
                    </div>
                  ))}
                </div>

                {[{label:"Total Sales",val:String(dayEndSummary.totalSales),color:"var(--pos-text)"},{label:"Gross Revenue",val:`LKR ${formatNumber(dayEndSummary.totalRevenue)}`,color:"var(--pos-accent)"},{label:"Net (income − expenses)",val:`LKR ${formatNumber(dayEndSummary.netIncome ?? (dayEndSummary.totalRevenue - (dayEndSummary.expenses ?? 0)))}`,color:"var(--pos-success)"},{label:"Tax Collected",val:`LKR ${formatNumber(dayEndSummary.totalTax)}`,color:"var(--pos-warn)"},{label:"Total Discount",val:`LKR ${formatNumber(dayEndSummary.totalDiscount)}`,color:"var(--pos-success)"}].map(r=>(
                  <div key={r.label} className="flex justify-between py-1.5 border-b" style={{borderColor:"var(--pos-border)"}}>
                    <span className="text-xs" style={{color:"var(--pos-muted)"}}>{r.label}</span>
                    <span className="text-sm font-bold" style={{color:r.color}}>{r.val}</span>
                  </div>
                ))}
                {Object.entries(dayEndSummary.byPaymentMethod).length>0&&(
                  <div className="pt-1">
                    <p className="text-xs font-semibold mb-2" style={{color:"var(--pos-muted)"}}>By Payment Method</p>
                    {Object.entries(dayEndSummary.byPaymentMethod).map(([method,amt])=>(
                      <div key={method} className="flex justify-between text-xs py-1">
                        <span className="text-white">{method.replace(/_/g, " ")}</span>
                        <span className="font-bold tabular-nums" style={{color: method === "CASH" ? "var(--pos-success)" : "var(--pos-accent)"}}>LKR {formatNumber(amt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="p-3 pt-0 space-y-2">
                {dayEndSummary.cash?.shiftOpen && (
                  <button
                    type="button"
                    onClick={() => { setShowDayEnd(false); setShowCashClose(true); }}
                    className="w-full h-10 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2"
                    style={{ background: "var(--pos-success-grad)" }}
                  >
                    <Banknote className="h-4 w-4" /> Count & Close Shift
                  </button>
                )}
                <button onClick={()=>setShowDayEnd(false)} className="w-full h-10 rounded-xl text-sm font-bold text-white" style={{background:"var(--pos-accent-grad)"}}>Done</button>
                <button
                  type="button"
                  onClick={() => {
                    const html = `<!DOCTYPE html><html><body style="font-family:monospace;padding:16px"><h2>Cashier Shift Summary</h2><p>${dayEndSummary.date}</p><p>Sales: ${dayEndSummary.totalSales}</p><p>Revenue: LKR ${Number(dayEndSummary.totalRevenue).toFixed(2)}</p><p>Tax: LKR ${Number(dayEndSummary.totalTax).toFixed(2)}</p><p>Discount: LKR ${Number(dayEndSummary.totalDiscount).toFixed(2)}</p>${dayEndSummary.cash?.expectedInDrawer!=null?`<p>Expected drawer: LKR ${Number(dayEndSummary.cash.expectedInDrawer).toFixed(2)}</p>`:""}<script>window.print()</script></body></html>`;
                    const w = window.open("", "_blank", "width=420,height=600");
                    if (w) { w.document.write(html); w.document.close(); }
                  }}
                  className="w-full h-10 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 border"
                  style={{ borderColor: "var(--pos-border)", color: "var(--pos-text-secondary)" }}
                >
                  <Printer className="h-4 w-4" /> Print Shift Summary
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}</AnimatePresence>

        {/* CUSTOMER SEARCH — now inline dropdown in cart panel */}

        {/* HELD BILLS MODAL */}
        <AnimatePresence>{showHeldBills&&(
          <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[110] flex items-center justify-center p-4" style={{background:"rgba(0,0,0,0.7)"}} onClick={()=>setShowHeldBills(false)}>
            <motion.div initial={{scale:0.95,y:12}} animate={{scale:1,y:0}} exit={{scale:0.95,y:12}} onClick={e=>e.stopPropagation()} className="rounded-2xl border shadow-2xl w-full max-w-3xl overflow-hidden max-h-[85vh] flex flex-col" style={{background:"var(--pos-panel)",borderColor:"var(--pos-border)"}}>
              <div className="flex items-center justify-between p-4 border-b shrink-0" style={{borderColor:"var(--pos-border)"}}>
                <div className="flex items-center gap-2">
                  <PauseCircle className="h-4 w-4" style={{color:"var(--pos-warn)"}}/>
                  <h2 className="text-white font-bold text-sm">Held Bills ({serverHeldBills.length})</h2>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={()=>void loadHeldBills()} className="h-8 px-3 rounded-lg text-xs font-semibold border" style={{borderColor:"var(--pos-border)",color:"var(--pos-muted)"}}>
                    <RefreshCw className={cn("h-3.5 w-3.5 inline mr-1",holdsLoading&&"animate-spin")}/>Refresh
                  </button>
                  <button onClick={()=>{if(items.length>0){void handleHoldBill();setShowHeldBills(false);}else toast.info("Cart is empty");}} className="h-8 px-3 rounded-lg text-xs font-bold text-white" style={{background:"var(--pos-accent)"}}>
                    Hold current
                  </button>
                  <button onClick={()=>setShowHeldBills(false)} className="p-1.5 rounded-lg hover:bg-white/10"><X className="h-4 w-4" style={{color:"var(--pos-muted)"}}/></button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                {holdsLoading?(<LoadingCenter size={88} />):serverHeldBills.length===0?(
                  <div className="flex flex-col items-center justify-center py-12" style={{color:"var(--pos-muted-2)"}}>
                    <PauseCircle className="h-12 w-12 mb-2 opacity-20"/>
                    <p className="text-sm">No bills on hold</p>
                    <p className="text-xs mt-1">Press F3 to hold the current cart</p>
                  </div>
                ):(
                  <div className="grid gap-3" style={{gridTemplateColumns:"repeat(auto-fill,minmax(260px,1fr))"}}>
                    {serverHeldBills.map((bill,idx)=>{
                      const billItems = bill.data?.items ?? [];
                      const billTotal = billItems.reduce((a,i)=>a+i.unitPrice*i.quantity,0);
                      const kbFocus = focusedHeldIdx === idx;
                      return (
                        <div key={bill.id} className="rounded-xl border p-3 flex flex-col gap-2" style={{background:"var(--pos-card)",borderColor:kbFocus?"var(--pos-accent)":"var(--pos-border)",boxShadow:kbFocus?"0 0 0 2px rgba(var(--pos-accent-rgb),0.35)":"none"}}>
                          <div className="flex items-start justify-between">
                            <div>
                              <p className="text-white text-xs font-bold">{bill.label ?? `Bill #${serverHeldBills.length-idx}`}</p>
                              <p className="text-[10px]" style={{color:"var(--pos-muted)"}}>{new Date(bill.createdAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})} · {billItems.length} item(s)</p>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{background:"var(--pos-warn-bg)",color:"var(--pos-warn)"}}>Reserved</span>
                          </div>
                          {bill.data?.customer&&<div className="flex items-center gap-2 px-2 py-1 rounded-lg" style={{background:"rgba(var(--pos-accent-rgb),0.1)"}}><User className="h-3 w-3" style={{color:"var(--pos-accent)"}}/><span className="text-xs text-white">{bill.data.customer.name}</span></div>}
                          <div className="space-y-0.5">{billItems.slice(0,3).map(i=><div key={i.variantId} className="flex justify-between text-[10px]"><span className="truncate flex-1 mr-2" style={{color:"var(--pos-text-secondary)"}}>{i.productName} ×{i.quantity}</span><span className="font-mono" style={{color:"var(--pos-muted)"}}>LKR {formatNumber(i.unitPrice*i.quantity)}</span></div>)}{billItems.length>3&&<p className="text-[10px]" style={{color:"var(--pos-muted-2)"}}>+{billItems.length-3} more</p>}</div>
                          <div className="flex items-center justify-between pt-1 border-t" style={{borderColor:"var(--pos-border)"}}>
                            <span className="text-white text-sm font-bold">LKR {formatNumber(billTotal)}</span>
                            <div className="flex gap-2">
                              <button onClick={()=>void handleDeleteHeldBill(bill.id)} className="px-2.5 h-7 rounded-lg text-[11px] font-semibold" style={{background:"rgba(239,68,68,0.15)",color:"#ef4444"}}>Delete</button>
                              <button onClick={()=>{void handleRestoreHeldBill(bill);setShowHeldBills(false);}} className="px-2.5 h-7 rounded-lg text-[11px] font-bold text-white" style={{background:"var(--pos-success)"}}>Restore</button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}</AnimatePresence>

        {/* RELOAD / RECHARGE MODAL */}
        <AnimatePresence>{showReload && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[110] flex items-center justify-center p-4"
            style={{ background: "rgba(0,0,0,0.7)" }}
            onClick={() => { setShowReload(false); setReloadPhone(""); }}
          >
            <motion.div
              initial={{ scale: 0.95, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="rounded-2xl border shadow-2xl w-full max-w-lg overflow-hidden max-h-[90vh] flex flex-col"
              style={{
                background: "var(--pos-panel)",
                borderColor: "var(--pos-border)",
                boxShadow: isPosLight ? "0 25px 50px rgba(15,23,42,0.18)" : "0 25px 50px rgba(0,0,0,0.45)",
              }}
            >
              <div className="flex items-center justify-between px-5 py-4 shrink-0" style={{ borderBottom: "1px solid var(--pos-border)" }}>
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-xl flex items-center justify-center" style={{ background: "rgba(var(--pos-accent-rgb),0.12)" }}>
                    <Smartphone className="h-4 w-4" style={{ color: "var(--pos-accent)" }} />
                  </div>
                  <div>
                    <h2 className="font-bold text-sm leading-tight" style={{ color: "var(--pos-text)" }}>Reload / Recharge</h2>
                    <p className="text-[10px] mt-0.5" style={{ color: "var(--pos-muted)" }}>Digital top-up or physical card</p>
                  </div>
                  <kbd className="text-[10px] font-mono rounded-md px-1.5 py-0.5 ml-1" style={{ background: "var(--pos-kbd)", color: "var(--pos-muted)" }}>L</kbd>
                </div>
                <button type="button" onClick={() => { setShowReload(false); setReloadPhone(""); }} className="p-2 rounded-xl transition-colors hover:bg-black/5" style={{ color: "var(--pos-muted)" }}>
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <PosReloadPanel
                  asModal
                  lightMode={isPosLight}
                  phone={reloadPhone}
                  onPhoneChange={setReloadPhone}
                  onBack={() => { setShowReload(false); setReloadPhone(""); }}
                  taxRate={taxRate}
                  onAddToCart={(item) => {
                    addItem(item);
                    setShowReload(false);
                    setReloadPhone("");
                  }}
                  onQuickSale={async (item) => {
                    const ok = await recordQuickReloadSale(item);
                    if (ok) {
                      setShowReload(false);
                      setReloadPhone("");
                    }
                    return ok;
                  }}
                />
              </div>
            </motion.div>
          </motion.div>
        )}</AnimatePresence>

        {/* REGISTER NEW CUSTOMER MODAL */}
        <AnimatePresence>{(showNewCust || cartShowNewCust) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[120] flex items-center justify-center p-4"
            style={{ background: "rgba(0,0,0,0.7)" }}
            data-pos-register-customer-modal=""
            onClick={closeRegisterCustomer}
          >
            <motion.div
              initial={{ scale: 0.95, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="rounded-2xl border shadow-2xl w-full max-w-lg overflow-hidden max-h-[90vh] flex flex-col"
              style={{
                background: "var(--pos-panel)",
                borderColor: "var(--pos-border)",
                boxShadow: isPosLight ? "0 25px 50px rgba(15,23,42,0.18)" : "0 25px 50px rgba(0,0,0,0.45)",
              }}
            >
              <div className="flex items-center justify-between px-5 py-4 shrink-0" style={{ borderBottom: "1px solid var(--pos-border)" }}>
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-xl flex items-center justify-center" style={{ background: "rgba(var(--pos-accent-rgb),0.12)" }}>
                    <User className="h-4 w-4" style={{ color: "var(--pos-accent)" }} />
                  </div>
                  <div>
                    <h2 className="font-bold text-sm leading-tight" style={{ color: "var(--pos-text)" }}>Register New Customer</h2>
                    <p className="text-[10px] mt-0.5" style={{ color: "var(--pos-muted)" }}>Save and add to the current bill</p>
                  </div>
                  <kbd className="text-[10px] font-mono rounded-md px-1.5 py-0.5 ml-1" style={{ background: "var(--pos-kbd)", color: "var(--pos-muted)" }}>N</kbd>
                </div>
                <button type="button" onClick={closeRegisterCustomer} className="p-2 rounded-xl transition-colors hover:bg-black/5" style={{ color: "var(--pos-muted)" }}>
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold uppercase tracking-wider block" style={{ color: isPosLight ? "#64748b" : "var(--pos-muted)" }}>First Name *</label>
                    <input
                      value={newCustFirst}
                      onChange={(e) => setNewCustFirst(e.target.value)}
                      placeholder="John"
                      autoFocus
                      className="w-full h-11 px-4 rounded-xl text-sm outline-none transition-shadow focus:shadow-[0_0_0_3px_rgba(var(--pos-accent-rgb),0.18)]"
                      style={posCustomerFormStyles(isPosLight).input}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold uppercase tracking-wider block" style={{ color: isPosLight ? "#64748b" : "var(--pos-muted)" }}>Last Name</label>
                    <input
                      value={newCustLast}
                      onChange={(e) => setNewCustLast(e.target.value)}
                      placeholder="Doe"
                      className="w-full h-11 px-4 rounded-xl text-sm outline-none transition-shadow focus:shadow-[0_0_0_3px_rgba(var(--pos-accent-rgb),0.18)]"
                      style={posCustomerFormStyles(isPosLight).input}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold uppercase tracking-wider block" style={{ color: isPosLight ? "#64748b" : "var(--pos-muted)" }}>Phone *</label>
                    <input
                      value={newCustPhone}
                      onChange={(e) => setNewCustPhone(e.target.value)}
                      placeholder="077 123 4567"
                      inputMode="tel"
                      autoComplete="tel"
                      className="w-full h-11 px-4 rounded-xl text-sm outline-none font-mono transition-shadow focus:shadow-[0_0_0_3px_rgba(var(--pos-accent-rgb),0.18)]"
                      style={posCustomerFormStyles(isPosLight).input}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold uppercase tracking-wider block" style={{ color: isPosLight ? "#64748b" : "var(--pos-muted)" }}>Email</label>
                    <input
                      type="email"
                      value={newCustEmail}
                      onChange={(e) => setNewCustEmail(e.target.value)}
                      placeholder="john@email.com"
                      className="w-full h-11 px-4 rounded-xl text-sm outline-none transition-shadow focus:shadow-[0_0_0_3px_rgba(var(--pos-accent-rgb),0.18)]"
                      style={posCustomerFormStyles(isPosLight).input}
                    />
                  </div>
                </div>

                <PosNewCustomerCreditFields
                  lightMode={isPosLight}
                  creditLimit={newCustCreditLimit}
                  onCreditLimitChange={setNewCustCreditLimit}
                  payMode={newCustPayMode}
                  onPayModeChange={setNewCustPayMode}
                  customDays={newCustCustomDays}
                  onCustomDaysChange={setNewCustCustomDays}
                  salaryDate={newCustSalaryDate}
                  onSalaryDateChange={setNewCustSalaryDate}
                />
              </div>

              <div className="shrink-0 px-5 pb-5 pt-2" style={{ borderTop: "1px solid var(--pos-border)" }}>
                <button
                  type="button"
                  onClick={() => void saveNewCustomer()}
                  disabled={newCustSaving || !newCustFirst.trim() || !newCustPhone.trim()}
                  data-pos-on-accent=""
                  className="pos-cta w-full h-12 rounded-xl text-sm font-bold transition-all hover:opacity-90 flex items-center justify-center gap-2 disabled:opacity-40"
                  style={{ background: "var(--pos-accent-grad)", color: "#ffffff", boxShadow: "0 8px 20px rgba(var(--pos-accent-rgb),0.25)" }}
                >
                  {newCustSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  {newCustSaving ? "Saving..." : "Save & Add to Bill"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}</AnimatePresence>

        {/* NEW PRODUCT MODAL */}
        <AnimatePresence>{showQuickProduct && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[110] flex items-center justify-center p-4"
            style={{ background: "rgba(0,0,0,0.7)" }}
            onClick={() => setShowQuickProduct(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="rounded-2xl border shadow-2xl w-full max-w-lg overflow-hidden max-h-[90vh] flex flex-col"
              style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
            >
              <div className="flex items-center justify-between p-4 border-b shrink-0" style={{ borderColor: "var(--pos-border)" }}>
                <div className="flex items-center gap-2">
                  <PackagePlus className="h-4 w-4" style={{ color: "var(--pos-accent)" }} />
                  <h2 className="text-white font-bold text-sm">New Product</h2>
                  <kbd className="text-[10px] font-mono rounded px-1.5 py-0.5 ml-1" style={{ background: "var(--pos-kbd)", color: "var(--pos-muted)", border: "1px solid var(--pos-border)" }}>Q</kbd>
                </div>
                <button type="button" onClick={() => setShowQuickProduct(false)} className="p-1.5 rounded-lg hover:bg-white/10">
                  <X className="h-4 w-4" style={{ color: "var(--pos-muted)" }} />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto">
                <PosQuickProductPanel
                  onBack={() => setShowQuickProduct(false)}
                  onCreated={() => {
                    void loadProducts();
                    setShowQuickProduct(false);
                  }}
                />
              </div>
            </motion.div>
          </motion.div>
        )}</AnimatePresence>

        {/* DEMO PRODUCT MODAL */}
        <AnimatePresence>{showDemoProduct && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[110] flex items-center justify-center p-4"
            style={{ background: "rgba(0,0,0,0.7)" }}
            onClick={() => setShowDemoProduct(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="rounded-2xl border shadow-2xl w-full max-w-lg overflow-hidden max-h-[90vh] flex flex-col"
              style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
            >
              <div className="flex items-center justify-between p-4 border-b shrink-0" style={{ borderColor: "var(--pos-border)" }}>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4" style={{ color: "var(--pos-success)" }} />
                  <h2 className="text-white font-bold text-sm">Demo Product</h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md" style={{ background: "rgba(16,185,129,0.15)", color: "#6ee7b7" }}>Bill only</span>
                  <kbd className="text-[10px] font-mono rounded px-1.5 py-0.5 ml-1" style={{ background: "var(--pos-kbd)", color: "var(--pos-muted)", border: "1px solid var(--pos-border)" }}>Y</kbd>
                </div>
                <button type="button" onClick={() => setShowDemoProduct(false)} className="p-1.5 rounded-lg hover:bg-white/10">
                  <X className="h-4 w-4" style={{ color: "var(--pos-muted)" }} />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto">
                <PosDemoProductPanel
                  onBack={() => setShowDemoProduct(false)}
                  taxRate={taxRate}
                  onAddToCart={(item) => {
                    if (!operatorCanSellBillOnly()) {
                      toast.warning(BILL_ONLY_MANAGER_MESSAGE, { duration: 6000 });
                    }
                    addItem(item);
                    setShowDemoProduct(false);
                  }}
                />
              </div>
            </motion.div>
          </motion.div>
        )}</AnimatePresence>

        {/* PRICE ABOVE MRP: reason required by the API (audited manager override) */}
        {priceReasonOpen && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.7)" }}>
            <div className="rounded-2xl border shadow-2xl w-full max-w-md p-5" style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}>
              <h2 className="text-white font-bold text-sm mb-1">Reason for selling above MRP</h2>
              <p className="text-xs mb-3" style={{ color: "var(--pos-muted)" }}>
                One or more items are priced above their maximum price. Enter why; it is saved with the sale for audit.
              </p>
              <textarea
                autoFocus
                value={priceReasonDraft}
                onChange={(e) => setPriceReasonDraft(e.target.value.slice(0, 300))}
                rows={3}
                placeholder="e.g. Price increased by supplier, label not updated"
                className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" }}
              />
              <div className="flex justify-end gap-2 mt-3">
                <button
                  type="button"
                  className="px-4 py-2 rounded-xl text-sm hover:bg-white/10"
                  style={{ color: "var(--pos-muted)" }}
                  onClick={() => { priceOverrideReasonRef.current = ""; setPriceReasonOpen(false); }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!priceReasonDraft.trim()}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
                  style={{ background: "var(--pos-success)" }}
                  onClick={() => {
                    priceOverrideReasonRef.current = priceReasonDraft.trim();
                    setPriceReasonOpen(false);
                    setTimeout(() => { void handleCheckout(); }, 0);
                  }}
                >
                  Save reason &amp; pay
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SHORTCUTS */}
        <AnimatePresence>{showShortcuts&&(
          <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[120] flex items-center justify-center p-4" style={{background:"rgba(0,0,0,0.7)"}} onClick={()=>setShowShortcuts(false)}>
            <motion.div initial={{scale:0.95}} animate={{scale:1}} exit={{scale:0.95}} onClick={e=>e.stopPropagation()} className="rounded-2xl border shadow-2xl w-full max-w-3xl p-5 max-h-[88vh] overflow-y-auto" style={{background:"var(--pos-panel)",borderColor:"var(--pos-border)"}}>
              <div className="flex items-center justify-between mb-4 sticky top-0 z-10 pb-2" style={{background:"var(--pos-panel)"}}>
                <div className="flex items-center gap-2">
                  <Keyboard className="h-4 w-4" style={{color:"var(--pos-accent)"}}/>
                  <span className="text-white font-bold text-sm">Keyboard — full POS</span>
                </div>
                <button onClick={()=>setShowShortcuts(false)} className="p-1 rounded hover:bg-white/10"><X className="h-4 w-4" style={{color:"var(--pos-muted)"}}/></button>
              </div>
              <div className="grid sm:grid-cols-2 gap-5">
                {POS_SHORTCUT_SECTIONS.map((section) => (
                  <div key={section.title}>
                    <p className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{color:"var(--pos-muted)"}}>{section.title}</p>
                    <div className="space-y-1">
                      {section.items.map(([k, d]) => (
                        <div key={`${section.title}-${k}`} className="flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-white/5 gap-3">
                          <kbd className="text-[10px] font-mono font-bold rounded px-2 py-0.5 shrink-0" style={{background:"var(--pos-input)",color:"var(--pos-text-secondary)",border:"1px solid var(--pos-border)"}}>{k}</kbd>
                          <span className="text-xs text-right flex-1" style={{color:"#94a3b8"}}>{d}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[10px] mt-4 text-center" style={{color:"var(--pos-muted-2)"}}>Tip: Ctrl+Enter = Pay Cash instantly · F9 = checkout popup</p>
            </motion.div>
          </motion.div>
        )}</AnimatePresence>
      </motion.div>
    </AnimatePresence>
  );
}