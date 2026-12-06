// Dummy data for the guest view of the dispatcher panel. Nothing here is a
// real person, order or driver, and the map points are rough spots in public
// areas of Addis Ababa (never a real customer's, driver's or owner's location): the names are made up, the emails are on
// example.com, and the phone numbers are in a reserved-looking range. It
// lives in memory only, so a reload puts everything back.
import type {
  ActiveDelivery,
  ApprovedDriver,
  AssignableOrder,
  DriverApplication,
  PendingClaim,
} from "@/app/dispatcher/actions";

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);

function driver(
  id: string,
  fullName: string,
  vehicleType: string,
  status: "pending" | "approved" | "rejected",
  extra: Partial<DriverApplication> = {}
): DriverApplication {
  return {
    id,
    fullName,
    phone: `+251 900 000 ${id.slice(-3)}`,
    email: `${fullName.split(" ")[0].toLowerCase()}@example.com`,
    city: "Addis Ababa",
    vehicleType,
    notes: null,
    status,
    flagCount: 0,
    blacklistedAt: null,
    reviewNote: null,
    reviewedAt: null,
    createdAt: daysAgo(3),
    ...extra,
  };
}

export const DEMO_APPLICATIONS: DriverApplication[] = [
  driver("demo-drv-101", "Yonas Bekele", "Motorcycle", "pending", {
    notes: "I know Bole, Kazanchis and Piassa well and can start this week.",
    createdAt: minutesAgo(50),
  }),
  driver("demo-drv-102", "Rahel Alemu", "Car", "pending", { createdAt: daysAgo(1) }),
  driver("demo-drv-103", "Samuel Girma", "Bicycle", "pending", {
    notes: "Short trips inside Sarbet and Gerji only.",
    email: null,
    createdAt: daysAgo(2),
  }),
  driver("demo-drv-201", "Dawit Haile", "Motorcycle", "approved", {
    reviewedAt: daysAgo(12),
    reviewNote: "References checked.",
  }),
  driver("demo-drv-202", "Mekdes Tadesse", "Car", "approved", { reviewedAt: daysAgo(9), flagCount: 1 }),
  driver("demo-drv-203", "Tesfaye Molla", "Motorcycle", "approved", {
    reviewedAt: daysAgo(30),
    flagCount: 3,
    blacklistedAt: daysAgo(4),
  }),
  driver("demo-drv-301", "Abel Kassa", "On Foot", "rejected", {
    reviewedAt: daysAgo(6),
    reviewNote: "Outside the delivery area.",
  }),
];

function order(
  id: string,
  customerName: string,
  shippingAddress: string,
  totalAmount: string,
  lat: string | null,
  lng: string | null
): AssignableOrder {
  return {
    id,
    userId: null,
    customerName,
    customerEmail: `${customerName.split(" ")[0].toLowerCase()}@example.com`,
    customerPhone: "+251 900 000 000",
    shippingAddress,
    city: "Addis Ababa",
    notes: null,
    customerLat: lat,
    customerLng: lng,
    totalAmount,
    discountAmount: "0.00",
    discountNote: null,
    status: "ready_for_delivery",
    paymentStatus: "paid",
    chapaTxRef: null,
    trackingNote: null,
    createdAt: daysAgo(1),
  } as AssignableOrder;
}

export const DEMO_ORDERS: AssignableOrder[] = [
  order("a1b2c3d4-demo-0001", "Hana Tesfaye", "Bole, near the airport road", "18500.00", "8.995000", "38.785000"),
  order("e5f6a7b8-demo-0002", "Biniam Worku", "Gerji, behind the church", "7200.00", "9.0041", "38.8131"),
  order("c9d0e1f2-demo-0003", "Selamawit Desta", "Kazanchis, near the Nile Hotel", "26400.00", null, null),
];

export const DEMO_DRIVERS: ApprovedDriver[] = DEMO_APPLICATIONS.filter(
  (a) => a.status === "approved" && !a.blacklistedAt
);

export const DEMO_ACTIVE: ActiveDelivery[] = [
  {
    assignmentId: "demo-asg-1",
    orderId: "77aa88bb-demo-0101",
    customerName: "Mulugeta Assefa",
    driverName: "Dawit Haile",
    orderStatus: "on_the_road",
    assignedAt: minutesAgo(70),
    magicToken: "sample-link-1",
  },
];

export const DEMO_CLAIMS: PendingClaim[] = [
  {
    claimId: "demo-clm-1",
    claimType: "near_destination",
    driverLat: "9.0108",
    driverLng: "38.7620",
    distanceMeters: "180.0",
    pinEntered: null,
    pinMatched: null,
    createdAt: minutesAgo(6),
    orderId: "77aa88bb-demo-0101",
    customerName: "Mulugeta Assefa",
    driverId: "demo-drv-201",
    driverName: "Dawit Haile",
    driverFlagCount: 0,
  },
  {
    claimId: "demo-clm-2",
    claimType: "delivered",
    driverLat: "9.0301",
    driverLng: "38.7402",
    distanceMeters: "2400.0",
    pinEntered: "123456",
    pinMatched: true,
    createdAt: minutesAgo(25),
    orderId: "5c5d5e5f-demo-0102",
    customerName: "Eden Mamo",
    driverId: "demo-drv-202",
    driverName: "Mekdes Tadesse",
    driverFlagCount: 1,
  },
  {
    claimId: "demo-clm-3",
    claimType: "started_driving",
    driverLat: null,
    driverLng: null,
    distanceMeters: null,
    pinEntered: null,
    pinMatched: null,
    createdAt: minutesAgo(2),
    orderId: "9a9b9c9d-demo-0103",
    customerName: "Tigist Yilma",
    driverId: "demo-drv-201",
    driverName: "Dawit Haile",
    driverFlagCount: 0,
  },
];
