import { Shop, ShopPriceItem, UserCoordinates } from './types';
import { supabase, isSupabaseConfigured } from './supabase';

export const DEFAULT_PRICE_ITEMS: Omit<ShopPriceItem, 'id' | 'shop_id'>[] = [
  { item_key: 'bw_a4_single', label: 'B&W A4 (Single Sided)', category: 'bw', price: 2.0, is_enabled: true, unit: 'per page' },
  { item_key: 'bw_a4_double', label: 'B&W A4 (Double Sided)', category: 'bw', price: 3.0, is_enabled: true, unit: 'per sheet' },
  { item_key: 'bw_a3', label: 'B&W A3 Size', category: 'bw', price: 5.0, is_enabled: true, unit: 'per page' },
  { item_key: 'color_a4', label: 'Color Print A4', category: 'color', price: 10.0, is_enabled: true, unit: 'per page' },
  { item_key: 'color_a3', label: 'Color Print A3', category: 'color', price: 20.0, is_enabled: true, unit: 'per page' },
  { item_key: 'spiral_binding', label: 'Spiral Binding (up to 100 pgs)', category: 'extra', price: 35.0, is_enabled: true, unit: 'per book' },
  { item_key: 'lamination', label: 'Lamination (A4 Document)', category: 'extra', price: 25.0, is_enabled: true, unit: 'per sheet' },
  { item_key: 'passport_photo', label: 'Passport Size Photos (8 pcs)', category: 'extra', price: 60.0, is_enabled: true, unit: 'per set' },
];

// 5 Sample seed shops in Bangalore, Karnataka, India
export const SEED_SHOPS: Shop[] = [
  {
    id: 'shop-blr-01',
    owner_id: 'demo-shopkeeper-uuid',
    name: 'Sri Balaji Xerox & Digital Color Lab',
    phone: '+919123456789',
    address: 'Shop 4, 5th Cross, 60 Feet Road, 6th Block, Koramangala, Bengaluru',
    pincode: '560095',
    latitude: 12.9352,
    longitude: 77.6245,
    opens_at: '08:30',
    closes_at: '22:00',
    working_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    is_open: true,
    gst_number: '29ABCDE1234F1Z5',
    photos: [
      'https://images.unsplash.com/photo-1568667256549-094345857637?auto=format&fit=crop&w=600&q=80',
      'https://images.unsplash.com/photo-1589330694653-ded6df03f754?auto=format&fit=crop&w=600&q=80',
    ],
    status: 'approved',
    rating: 4.8,
    review_count: 142,
    starting_price: 2.0,
    prices: DEFAULT_PRICE_ITEMS.map((item, idx) => ({ ...item, id: `p-1-${idx}`, shop_id: 'shop-blr-01' })),
  },
  {
    id: 'shop-blr-02',
    owner_id: 'seed-owner-02',
    name: 'QuickPrint & Xerox Hub (Near College)',
    phone: '+919845123456',
    address: 'Opposite Jyoti Nivas College, 1st Main, Koramangala 5th Block, Bengaluru',
    pincode: '560095',
    latitude: 12.9341,
    longitude: 77.6189,
    opens_at: '08:00',
    closes_at: '21:30',
    working_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    is_open: true,
    gst_number: '29FGHIJ5678K2Z6',
    photos: [
      'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80',
    ],
    status: 'approved',
    rating: 4.6,
    review_count: 98,
    starting_price: 1.5,
    prices: DEFAULT_PRICE_ITEMS.map((item, idx) => ({
      ...item,
      id: `p-2-${idx}`,
      shop_id: 'shop-blr-02',
      price: item.item_key === 'bw_a4_single' ? 1.5 : item.price,
    })),
  },
  {
    id: 'shop-blr-03',
    owner_id: 'seed-owner-03',
    name: 'PrintZone & Document Station',
    phone: '+919731234567',
    address: '100ft Road, 12th Main, HAL 2nd Stage, Indiranagar, Bengaluru',
    pincode: '560038',
    latitude: 12.9719,
    longitude: 77.6412,
    opens_at: '09:00',
    closes_at: '21:00',
    working_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    is_open: false,
    gst_number: null,
    photos: [
      'https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&q=80',
    ],
    status: 'approved',
    rating: 4.7,
    review_count: 85,
    starting_price: 2.0,
    prices: DEFAULT_PRICE_ITEMS.map((item, idx) => ({ ...item, id: `p-3-${idx}`, shop_id: 'shop-blr-03' })),
  },
  {
    id: 'shop-blr-04',
    owner_id: 'seed-owner-04',
    name: 'Om Sai Digital Prints & Spiral Binder',
    phone: '+919945678901',
    address: '27th Main Road, Sector 1, HSR Layout, Bengaluru',
    pincode: '560102',
    latitude: 12.9121,
    longitude: 77.6446,
    opens_at: '08:30',
    closes_at: '22:30',
    working_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    is_open: true,
    gst_number: '29KLMNO9012P3Z7',
    photos: [
      'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=600&q=80',
    ],
    status: 'approved',
    rating: 4.9,
    review_count: 210,
    starting_price: 2.0,
    prices: DEFAULT_PRICE_ITEMS.map((item, idx) => ({ ...item, id: `p-4-${idx}`, shop_id: 'shop-blr-04' })),
  },
  {
    id: 'shop-blr-05',
    owner_id: 'seed-owner-05',
    name: 'National Xerox & Stationary Mart',
    phone: '+919886543210',
    address: 'Near Forum South Mall, 10th Cross, BTM Layout 2nd Stage, Bengaluru',
    pincode: '560076',
    latitude: 12.9165,
    longitude: 77.6101,
    opens_at: '09:00',
    closes_at: '20:30',
    working_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    is_open: true,
    gst_number: null,
    photos: [
      'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?auto=format&fit=crop&w=600&q=80',
    ],
    status: 'approved',
    rating: 4.5,
    review_count: 64,
    starting_price: 2.5,
    prices: DEFAULT_PRICE_ITEMS.map((item, idx) => ({
      ...item,
      id: `p-5-${idx}`,
      shop_id: 'shop-blr-05',
      price: item.item_key === 'bw_a4_single' ? 2.5 : item.price,
    })),
  },
];

// Area presets for manual selection
export const AREA_PRESETS: { name: string; pincode: string; lat: number; lng: number }[] = [
  { name: 'Koramangala, Bengaluru', pincode: '560095', lat: 12.9352, lng: 77.6245 },
  { name: 'Indiranagar, Bengaluru', pincode: '560038', lat: 12.9719, lng: 77.6412 },
  { name: 'HSR Layout, Bengaluru', pincode: '560102', lat: 12.9121, lng: 77.6446 },
  { name: 'BTM Layout, Bengaluru', pincode: '560076', lat: 12.9165, lng: 77.6101 },
  { name: 'Connaught Place, New Delhi', pincode: '110001', lat: 28.6315, lng: 77.2167 },
  { name: 'Andheri West, Mumbai', pincode: '400058', lat: 19.1363, lng: 72.8277 },
];

const LOCAL_STORAGE_SHOPS_KEY = 'eazyprint_local_shops';
const LOCAL_STORAGE_LOC_KEY = 'eazyprint_last_location';

export class ShopsService {
  // Haversine distance formula in kilometers
  static calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth's radius in km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return parseFloat((R * c).toFixed(2));
  }

  static getLocalShops(): Shop[] {
    if (typeof window === 'undefined') return SEED_SHOPS;
    try {
      const data = localStorage.getItem(LOCAL_STORAGE_SHOPS_KEY);
      if (!data) {
        localStorage.setItem(LOCAL_STORAGE_SHOPS_KEY, JSON.stringify(SEED_SHOPS));
        return SEED_SHOPS;
      }
      return JSON.parse(data);
    } catch {
      return SEED_SHOPS;
    }
  }

  static saveLocalShops(shops: Shop[]) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(LOCAL_STORAGE_SHOPS_KEY, JSON.stringify(shops));
      // Dispatch custom storage event for live tab sync
      window.dispatchEvent(new Event('eazyprint_shops_updated'));
    } catch (e) {
      console.error('Failed to save shops:', e);
    }
  }

  // Get nearby approved shops sorted by distance
  static async getNearbyShops(
    userCoords: UserCoordinates,
    radiusKm: number = 5,
    filters?: { openOnly?: boolean; search?: string }
  ): Promise<Shop[]> {
    // Query live PostgreSQL API with PostGIS
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams({
          lat: userCoords.latitude.toString(),
          lng: userCoords.longitude.toString(),
          radius: radiusKm.toString(),
          ...(filters?.openOnly ? { openOnly: 'true' } : {}),
          ...(filters?.search ? { search: filters.search } : {}),
        });
        const res = await fetch(`/api/shops/nearby?${params.toString()}`);
        if (res.ok) {
          const json = await res.json();
          if (json.shops && Array.isArray(json.shops) && json.shops.length > 0) {
            return json.shops;
          }
        }
      } catch (e) {
        console.warn('API getNearbyShops failed, falling back to local calculation:', e);
      }
    }

    // Local / Offline fallback calculation
    const all = this.getLocalShops();
    const approved = all.filter((s) => s.status === 'approved');

    let processed: Shop[] = approved.map((shop) => {
      const dist = this.calculateDistanceKm(
        userCoords.latitude,
        userCoords.longitude,
        shop.latitude,
        shop.longitude
      );
      return {
        ...shop,
        distance_km: dist,
        starting_price: shop.starting_price || 2.0,
      };
    });

    // Filter by radius
    processed = processed.filter((shop) => (shop.distance_km || 0) <= radiusKm);

    // Filter by openOnly
    if (filters?.openOnly) {
      processed = processed.filter((s) => s.is_open);
    }

    // Filter by search query
    if (filters?.search?.trim()) {
      const q = filters.search.toLowerCase().trim();
      processed = processed.filter(
        (s) => s.name.toLowerCase().includes(q) || s.address.toLowerCase().includes(q)
      );
    }

    // Sort nearest first by default
    processed.sort((a, b) => (a.distance_km || 0) - (b.distance_km || 0));

    return processed;
  }

  // Fetch shop by ID
  static async getShopById(shopId: string, userCoords?: UserCoordinates): Promise<Shop | null> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('shops')
          .select('*, shop_prices(*)')
          .eq('id', shopId)
          .single();

        if (!error && data) {
          const dist = userCoords
            ? this.calculateDistanceKm(userCoords.latitude, userCoords.longitude, data.latitude, data.longitude)
            : undefined;
          return {
            ...data,
            prices: data.shop_prices || [],
            distance_km: dist,
          };
        }
      } catch (e) {
        console.warn('Supabase getShopById error:', e);
      }
    }

    const localShops = this.getLocalShops();
    const found = localShops.find((s) => s.id === shopId);
    if (!found) return null;

    if (userCoords) {
      found.distance_km = this.calculateDistanceKm(
        userCoords.latitude,
        userCoords.longitude,
        found.latitude,
        found.longitude
      );
    }
    return found;
  }

  // Fetch shop owned by a given user
  static async getOwnerShop(ownerId: string): Promise<Shop | null> {
    if (typeof window !== 'undefined') {
      try {
        const res = await fetch(`/api/shops/owner?ownerId=${encodeURIComponent(ownerId)}`);
        if (res.ok) {
          const json = await res.json();
          if (json.shop) return json.shop;
        }
      } catch (e) {
        console.warn('API getOwnerShop error:', e);
      }
    }

    const localShops = this.getLocalShops();
    return localShops.find((s) => s.owner_id === ownerId) || null;
  }

  // Register or update shop
  static async saveShop(shopData: Partial<Shop> & { owner_id: string; name: string }): Promise<Shop> {
    const isNew = !shopData.id;
    const shopId = shopData.id || `shop_${Date.now()}`;

    const newShop: Shop = {
      id: shopId,
      owner_id: shopData.owner_id,
      name: shopData.name,
      phone: shopData.phone || '',
      address: shopData.address || '',
      pincode: shopData.pincode || '',
      latitude: shopData.latitude || 12.9352,
      longitude: shopData.longitude || 77.6245,
      opens_at: shopData.opens_at || '09:00',
      closes_at: shopData.closes_at || '21:30',
      working_days: shopData.working_days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      is_open: shopData.is_open ?? true,
      gst_number: shopData.gst_number || null,
      photos: shopData.photos && shopData.photos.length > 0
        ? shopData.photos
        : ['https://images.unsplash.com/photo-1568667256549-094345857637?auto=format&fit=crop&w=600&q=80'],
      status: shopData.status || 'approved', // Auto-approved for MVP test ease
      rating: shopData.rating || 4.8,
      review_count: shopData.review_count || 12,
      created_at: shopData.created_at || new Date().toISOString(),
      prices: shopData.prices || DEFAULT_PRICE_ITEMS.map((item, idx) => ({ ...item, id: `p-${idx}`, shop_id: shopId })),
      starting_price: shopData.starting_price || 2.0,
    };

    if (typeof window !== 'undefined') {
      try {
        await fetch('/api/shops/owner', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newShop),
        });
      } catch (e) {
        console.warn('Failed to upsert shop in API:', e);
      }
    }

    const localShops = this.getLocalShops();
    const existingIdx = localShops.findIndex((s) => s.id === newShop.id || s.owner_id === newShop.owner_id);
    if (existingIdx >= 0) {
      localShops[existingIdx] = { ...localShops[existingIdx], ...newShop };
    } else {
      localShops.unshift(newShop);
    }
    this.saveLocalShops(localShops);

    return newShop;
  }

  // Toggle open/closed
  static async toggleShopOpen(shopId: string, isOpen: boolean): Promise<void> {
    if (typeof window !== 'undefined') {
      try {
        await fetch('/api/shops/owner', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ shopId, is_open: isOpen }),
        });
      } catch (e) {
        console.warn('API toggle error:', e);
      }
    }

    const localShops = this.getLocalShops();
    const shop = localShops.find((s) => s.id === shopId);
    if (shop) {
      shop.is_open = isOpen;
      this.saveLocalShops(localShops);
    }
  }

  // Update prices
  static async saveShopPrices(shopId: string, prices: ShopPriceItem[]): Promise<void> {
    const minBwPrice = prices.find((p) => p.item_key === 'bw_a4_single' && p.is_enabled)?.price || 2.0;

    if (typeof window !== 'undefined') {
      try {
        await fetch('/api/shops/prices', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ shopId, prices }),
        });
      } catch (e) {
        console.warn('API saveShopPrices error:', e);
      }
    }

    const localShops = this.getLocalShops();
    const shop = localShops.find((s) => s.id === shopId);
    if (shop) {
      shop.prices = prices;
      shop.starting_price = minBwPrice;
      this.saveLocalShops(localShops);
    }
  }

  // Location helpers
  static getCachedLocation(): UserCoordinates {
    if (typeof window === 'undefined') {
      return { latitude: 12.9352, longitude: 77.6245, areaName: 'Koramangala, Bengaluru' };
    }
    try {
      const data = localStorage.getItem(LOCAL_STORAGE_LOC_KEY);
      if (data) return JSON.parse(data);
    } catch {}
    return { latitude: 12.9352, longitude: 77.6245, areaName: 'Koramangala, Bengaluru' };
  }

  static saveCachedLocation(coords: UserCoordinates) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(LOCAL_STORAGE_LOC_KEY, JSON.stringify(coords));
    } catch {}
  }
}
