export interface PincodeRecord {
  pincode: string;
  city: string;
  state: string;
  district?: string;
}

const PINCODES: PincodeRecord[] = [
  { pincode: '110001', city: 'New Delhi', state: 'Delhi', district: 'Central Delhi' },
  { pincode: '400001', city: 'Mumbai', state: 'Maharashtra', district: 'Mumbai' },
  { pincode: '560001', city: 'Bengaluru', state: 'Karnataka', district: 'Bengaluru Urban' },
  { pincode: '600001', city: 'Chennai', state: 'Tamil Nadu', district: 'Chennai' },
  { pincode: '700001', city: 'Kolkata', state: 'West Bengal', district: 'Kolkata' },
  { pincode: '500001', city: 'Hyderabad', state: 'Telangana', district: 'Hyderabad' },
  { pincode: '411001', city: 'Pune', state: 'Maharashtra', district: 'Pune' },
  { pincode: '380001', city: 'Ahmedabad', state: 'Gujarat', district: 'Ahmedabad' },
  { pincode: '302001', city: 'Jaipur', state: 'Rajasthan', district: 'Jaipur' },
  { pincode: '226001', city: 'Lucknow', state: 'Uttar Pradesh', district: 'Lucknow' },
  { pincode: '421302', city: 'Bhiwandi', state: 'Maharashtra', district: 'Thane' },
  { pincode: '122001', city: 'Gurugram', state: 'Haryana', district: 'Gurugram' },
  { pincode: '201301', city: 'Noida', state: 'Uttar Pradesh', district: 'Gautam Buddha Nagar' },
];

const PIN_MAP = new Map(PINCODES.map((p) => [p.pincode, p]));

export function lookupPincode(pin: string): PincodeRecord | null {
  const normalized = pin.replace(/\D/g, '').slice(0, 6);
  if (normalized.length !== 6) return null;
  return PIN_MAP.get(normalized) ?? null;
}

export async function lookupPincodeRemote(pin: string): Promise<PincodeRecord | null> {
  const local = lookupPincode(pin);
  if (local) return local;
  const normalized = pin.replace(/\D/g, '').slice(0, 6);
  if (normalized.length !== 6) return null;
  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${normalized}`, {
      signal: AbortSignal.timeout(4000),
    });
    const data = (await res.json()) as Array<{
      Status: string;
      PostOffice?: Array<{ District: string; State: string; Name: string }>;
    }>;
    const office = data[0]?.PostOffice?.[0];
    if (!office || data[0]?.Status !== 'Success') return null;
    return {
      pincode: normalized,
      city: office.District,
      state: office.State,
      district: office.Name,
    };
  } catch {
    return null;
  }
}
