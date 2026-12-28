import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address").toLowerCase().trim(),
  password: z.string().min(1, "Password is required"),
});

export const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100).trim(),
  email: z.string().email("Enter a valid email address").toLowerCase().trim(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain an uppercase letter")
    .regex(/[0-9]/, "Password must contain a number"),
  phone: z.string().max(30).optional().or(z.literal("")),
  company: z.string().max(120).optional().or(z.literal("")),
  role: z.enum(["CUSTOMER", "DRIVER"]).optional().default("CUSTOMER"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email("Enter a valid email address").toLowerCase().trim(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10, "Invalid reset token"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain an uppercase letter")
    .regex(/[0-9]/, "Password must contain a number"),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain an uppercase letter")
    .regex(/[0-9]/, "Password must contain a number"),
});

export const profileUpdateSchema = z.object({
  name: z.string().min(2).max(100).trim().optional(),
  phone: z.string().max(30).optional().nullable(),
  company: z.string().max(120).optional().nullable(),
  address: z.string().max(250).optional().nullable(),
});

export const createShipmentSchema = z.object({
  customerId: z.string().min(1).optional(),
  driverId: z.string().optional().nullable(),
  vehicleId: z.string().optional().nullable(),
  routeId: z.string().optional().nullable(),
  originWarehouseId: z.string().optional().nullable(),
  destWarehouseId: z.string().optional().nullable(),
  pickupAddress: z.string().min(3, "Pickup address is required").max(250),
  pickupCity: z.string().min(2, "Pickup city is required").max(100),
  pickupLat: z.coerce.number().min(-90).max(90),
  pickupLng: z.coerce.number().min(-180).max(180),
  deliveryAddress: z.string().min(3, "Delivery address is required").max(250),
  deliveryCity: z.string().min(2, "Delivery city is required").max(100),
  deliveryLat: z.coerce.number().min(-90).max(90),
  deliveryLng: z.coerce.number().min(-180).max(180),
  packageDescription: z.string().min(2, "Description is required").max(500),
  weightKg: z.coerce.number().positive("Weight must be positive").max(100000),
  dimensions: z.string().max(80).optional().nullable(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  estimatedDelivery: z.string().min(1, "Estimated delivery date is required"),
  priceUsd: z.coerce.number().nonnegative().max(1000000).optional(),
  notes: z.string().max(1000).optional().nullable(),
});

export const updateShipmentSchema = createShipmentSchema.partial().extend({
  status: z
    .enum([
      "PENDING",
      "ASSIGNED",
      "PICKED_UP",
      "IN_TRANSIT",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "CANCELLED",
    ])
    .optional(),
});

export const assignShipmentSchema = z.object({
  driverId: z.string().min(1, "Driver is required"),
  vehicleId: z.string().optional().nullable(),
  routeId: z.string().optional().nullable(),
});

export const shipmentStatusSchema = z.object({
  status: z.enum([
    "PENDING",
    "ASSIGNED",
    "PICKED_UP",
    "IN_TRANSIT",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
  ]),
  locationName: z.string().max(160).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  notes: z.string().max(500).optional(),
  recipientName: z.string().max(120).optional(),
  proofNotes: z.string().max(500).optional(),
});

export const trackingUpdateSchema = z.object({
  status: z
    .enum([
      "PENDING",
      "ASSIGNED",
      "PICKED_UP",
      "IN_TRANSIT",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "CANCELLED",
    ])
    .optional(),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  locationName: z.string().min(2).max(160),
  speedKmh: z.coerce.number().min(0).max(200).optional().default(0),
  heading: z.coerce.number().min(0).max(360).optional().default(0),
  notes: z.string().max(500).optional(),
  isSimulated: z.boolean().optional().default(false),
});

export const createDriverSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(8).optional(),
  phone: z.string().max(30).optional().nullable(),
  licenseNumber: z.string().min(3).max(50),
  licenseClass: z.string().min(1).max(30).default("CDL-A"),
  licenseExpiry: z.string().min(1),
  experienceYears: z.coerce.number().int().min(0).max(60).default(1),
  availability: z
    .enum(["AVAILABLE", "ON_DUTY", "ON_LEAVE", "OFFLINE"])
    .default("AVAILABLE"),
  address: z.string().max(250).optional().nullable(),
  emergencyContact: z.string().max(100).optional().nullable(),
  assignedVehicleId: z.string().optional().nullable(),
});

export const updateDriverSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  phone: z.string().max(30).optional().nullable(),
  licenseNumber: z.string().min(3).max(50).optional(),
  licenseClass: z.string().min(1).max(30).optional(),
  licenseExpiry: z.string().optional(),
  experienceYears: z.coerce.number().int().min(0).max(60).optional(),
  availability: z.enum(["AVAILABLE", "ON_DUTY", "ON_LEAVE", "OFFLINE"]).optional(),
  address: z.string().max(250).optional().nullable(),
  emergencyContact: z.string().max(100).optional().nullable(),
  assignedVehicleId: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
});

export const createVehicleSchema = z.object({
  registrationNumber: z.string().min(2).max(40).toUpperCase().trim(),
  vehicleType: z.enum(["TRUCK", "VAN", "CARGO_VAN", "TRAILER", "REFRIGERATED", "BIKE"]),
  make: z.string().min(1).max(80),
  model: z.string().min(1).max(80),
  year: z.coerce.number().int().min(1990).max(2030),
  capacityKg: z.coerce.number().positive().max(100000),
  fuelType: z.enum(["DIESEL", "PETROL", "ELECTRIC", "HYBRID", "CNG"]),
  fuelLevelPct: z.coerce.number().int().min(0).max(100).default(100),
  mileageKm: z.coerce.number().nonnegative().default(0),
  status: z.enum(["AVAILABLE", "IN_USE", "MAINTENANCE", "RETIRED"]).default("AVAILABLE"),
  lastServiceDate: z.string().optional().nullable(),
  nextServiceDate: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export const updateVehicleSchema = createVehicleSchema.partial();

export const createMaintenanceSchema = z.object({
  vehicleId: z.string().min(1),
  type: z.enum([
    "ROUTINE_SERVICE",
    "OIL_CHANGE",
    "TIRE_REPLACEMENT",
    "BRAKE_INSPECTION",
    "ENGINE_REPAIR",
    "BATTERY_CHECK",
    "INSPECTION",
  ]),
  description: z.string().min(3).max(500),
  costUsd: z.coerce.number().nonnegative().default(0),
  serviceProvider: z.string().max(120).optional().nullable(),
  status: z
    .enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"])
    .default("SCHEDULED"),
  scheduledDate: z.string().min(1),
  completedDate: z.string().optional().nullable(),
  odometerKm: z.coerce.number().nonnegative().optional().nullable(),
});

export const updateMaintenanceSchema = createMaintenanceSchema.partial();

export const createRouteSchema = z.object({
  code: z.string().min(2).max(30).optional(),
  name: z.string().min(2).max(120),
  originName: z.string().min(2).max(160),
  originLat: z.coerce.number().min(-90).max(90),
  originLng: z.coerce.number().min(-180).max(180),
  destinationName: z.string().min(2).max(160),
  destinationLat: z.coerce.number().min(-90).max(90),
  destinationLng: z.coerce.number().min(-180).max(180),
  distanceKm: z.coerce.number().positive().optional(),
  estimatedMinutes: z.coerce.number().int().positive().optional(),
  waypoints: z
    .array(
      z.object({
        lat: z.number(),
        lng: z.number(),
        name: z.string().optional(),
      })
    )
    .optional(),
  status: z
    .enum(["PLANNED", "ACTIVE", "COMPLETED", "DELAYED", "CANCELLED"])
    .default("PLANNED"),
  driverId: z.string().optional().nullable(),
  vehicleId: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export const updateRouteSchema = createRouteSchema.partial();

export const createWarehouseSchema = z.object({
  code: z.string().min(2).max(30).toUpperCase().trim(),
  name: z.string().min(2).max(120),
  address: z.string().min(3).max(250),
  city: z.string().min(2).max(100),
  state: z.string().min(2).max(100),
  country: z.string().min(2).max(80).default("USA"),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  capacityUnits: z.coerce.number().int().positive(),
  occupiedUnits: z.coerce.number().int().nonnegative().default(0),
  managerName: z.string().max(100).optional().nullable(),
  contactPhone: z.string().max(30).optional().nullable(),
  status: z
    .enum(["OPERATIONAL", "FULL", "MAINTENANCE", "CLOSED"])
    .default("OPERATIONAL"),
});

export const updateWarehouseSchema = createWarehouseSchema.partial();

export const createInventorySchema = z.object({
  warehouseId: z.string().min(1),
  sku: z.string().min(2).max(40).toUpperCase().trim(),
  itemName: z.string().min(2).max(120),
  category: z.string().min(2).max(80),
  quantity: z.coerce.number().int().nonnegative(),
  unit: z.string().min(1).max(30).default("units"),
  reorderLevel: z.coerce.number().int().nonnegative().default(20),
  unitValueUsd: z.coerce.number().nonnegative().default(0),
});

export const updateInventorySchema = createInventorySchema.partial();

export const createFeedbackSchema = z.object({
  shipmentId: z.string().optional().nullable(),
  rating: z.coerce.number().int().min(1).max(5),
  category: z
    .enum(["DELIVERY_SPEED", "DRIVER_SERVICE", "TRACKING", "PACKAGING", "GENERAL"])
    .default("GENERAL"),
  comment: z.string().min(5, "Please share at least 5 characters").max(1000),
});

export const updateFeedbackSchema = z.object({
  status: z.enum(["OPEN", "REVIEWED", "RESOLVED"]).optional(),
  response: z.string().max(1000).optional().nullable(),
});

export const updateUserSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER", "DRIVER", "CUSTOMER"]).optional(),
  isActive: z.boolean().optional(),
  phone: z.string().max(30).optional().nullable(),
  company: z.string().max(120).optional().nullable(),
});
