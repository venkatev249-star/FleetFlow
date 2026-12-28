import "dotenv/config";
import bcrypt from "bcryptjs";
import {
  PrismaClient,
  Role,
  DriverAvailability,
  VehicleType,
  FuelType,
  VehicleStatus,
  ShipmentPriority,
  ShipmentStatus,
  RouteStatus,
  WarehouseStatus,
  MaintenanceType,
  MaintenanceStatus,
  NotificationType,
  FeedbackCategory,
  FeedbackStatus,
} from "@prisma/client";

const prisma = new PrismaClient();

function daysFromNow(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

function monthsAgo(months: number, day = 15): Date {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  d.setDate(day);
  return d;
}

async function main() {
  console.log("Seeding FleetFlow database...");
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || "Password@123";
  const passwordHash = await bcrypt.hash(defaultPassword, 12);

  // 1. Users (all 5 roles)
  const usersData = [
    {
      email: "superadmin@fleetflow.io",
      name: "Victoria Vance",
      role: Role.SUPER_ADMIN,
      phone: "+1-555-0100",
      company: "FleetFlow HQ",
      address: "100 Enterprise Blvd, Chicago, IL",
    },
    {
      email: "admin@fleetflow.io",
      name: "Marcus Chen",
      role: Role.ADMIN,
      phone: "+1-555-0101",
      company: "FleetFlow HQ",
      address: "100 Enterprise Blvd, Chicago, IL",
    },
    {
      email: "manager@fleetflow.io",
      name: "Elena Rodriguez",
      role: Role.FLEET_MANAGER,
      phone: "+1-555-0102",
      company: "FleetFlow Operations",
      address: "420 Logistics Way, Dallas, TX",
    },
    {
      email: "driver1@fleetflow.io",
      name: "Liam O'Connor",
      role: Role.DRIVER,
      phone: "+1-555-0201",
      company: "FleetFlow Fleet",
      address: "742 Oak Ridge Ave, Chicago, IL",
    },
    {
      email: "driver2@fleetflow.io",
      name: "Priya Nair",
      role: Role.DRIVER,
      phone: "+1-555-0202",
      company: "FleetFlow Fleet",
      address: "318 Pine St, Atlanta, GA",
    },
    {
      email: "driver3@fleetflow.io",
      name: "Carlos Mendez",
      role: Role.DRIVER,
      phone: "+1-555-0203",
      company: "FleetFlow Fleet",
      address: "955 Harbor Rd, Los Angeles, CA",
    },
    {
      email: "driver4@fleetflow.io",
      name: "Hannah Brooks",
      role: Role.DRIVER,
      phone: "+1-555-0204",
      company: "FleetFlow Fleet",
      address: "212 Liberty Blvd, New York, NY",
    },
    {
      email: "driver5@fleetflow.io",
      name: "Devon Carter",
      role: Role.DRIVER,
      phone: "+1-555-0205",
      company: "FleetFlow Fleet",
      address: "880 Commerce St, Dallas, TX",
    },
    {
      email: "customer@fleetflow.io",
      name: "Sophia Sterling",
      role: Role.CUSTOMER,
      phone: "+1-555-0301",
      company: "Apex Electronics Corp",
      address: "1500 Market St, San Francisco, CA",
    },
    {
      email: "customer2@fleetflow.io",
      name: "Daniel Kim",
      role: Role.CUSTOMER,
      phone: "+1-555-0302",
      company: "Nordic Home Goods",
      address: "75 State St, Boston, MA",
    },
    {
      email: "customer3@fleetflow.io",
      name: "Amara Okafor",
      role: Role.CUSTOMER,
      phone: "+1-555-0303",
      company: "MedCore Supplies",
      address: "2200 Peachtree St, Atlanta, GA",
    },
  ];

  const users: Record<string, { id: string; email: string; name: string }> = {};
  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, role: u.role, phone: u.phone, company: u.company, address: u.address },
      create: { ...u, passwordHash, isActive: true },
      select: { id: true, email: true, name: true },
    });
    users[u.email] = user;
  }

  // 2. Warehouses
  const warehousesData = [
    {
      code: "WH-CHI-01",
      name: "Midwest Central Hub",
      address: "1450 Freight Pkwy",
      city: "Chicago",
      state: "IL",
      country: "USA",
      latitude: 41.8781,
      longitude: -87.6298,
      capacityUnits: 12000,
      occupiedUnits: 8420,
      managerName: "Robert Hayes",
      contactPhone: "+1-312-555-0190",
      status: WarehouseStatus.OPERATIONAL,
    },
    {
      code: "WH-DAL-02",
      name: "Southwest Distribution Center",
      address: "8800 Intermodal Way",
      city: "Dallas",
      state: "TX",
      country: "USA",
      latitude: 32.7767,
      longitude: -96.797,
      capacityUnits: 10000,
      occupiedUnits: 6150,
      managerName: "Sandra Morales",
      contactPhone: "+1-214-555-0142",
      status: WarehouseStatus.OPERATIONAL,
    },
    {
      code: "WH-LAX-03",
      name: "Pacific Port Logistics",
      address: "2900 Terminal Blvd",
      city: "Los Angeles",
      state: "CA",
      country: "USA",
      latitude: 34.0522,
      longitude: -118.2437,
      capacityUnits: 15000,
      occupiedUnits: 14100,
      managerName: "Kevin Park",
      contactPhone: "+1-213-555-0175",
      status: WarehouseStatus.FULL,
    },
    {
      code: "WH-NYC-04",
      name: "Northeast Metro Depot",
      address: "550 Harbor Exchange",
      city: "Newark",
      state: "NJ",
      country: "USA",
      latitude: 40.7357,
      longitude: -74.1724,
      capacityUnits: 9500,
      occupiedUnits: 5830,
      managerName: "Rachel Greenwald",
      contactPhone: "+1-973-555-0163",
      status: WarehouseStatus.OPERATIONAL,
    },
    {
      code: "WH-ATL-05",
      name: "Southeast Freight Terminal",
      address: "330 Airport Cargo Dr",
      city: "Atlanta",
      state: "GA",
      country: "USA",
      latitude: 33.749,
      longitude: -84.388,
      capacityUnits: 8000,
      occupiedUnits: 4200,
      managerName: "Jerome Washington",
      contactPhone: "+1-404-555-0128",
      status: WarehouseStatus.MAINTENANCE,
    },
  ];

  const warehouses: Record<string, string> = {};
  for (const w of warehousesData) {
    const wh = await prisma.warehouse.upsert({
      where: { code: w.code },
      update: w,
      create: w,
    });
    warehouses[w.code] = wh.id;
  }

  // 3. Inventory items
  const inventoryData = [
    { warehouseId: warehouses["WH-CHI-01"], sku: "SKU-EL-1001", itemName: "Industrial IoT Sensors", category: "Electronics", quantity: 420, unit: "boxes", reorderLevel: 80, unitValueUsd: 145 },
    { warehouseId: warehouses["WH-CHI-01"], sku: "SKU-PK-1002", itemName: "Heavy-Duty Shipping Pallets", category: "Packaging", quantity: 1850, unit: "pallets", reorderLevel: 300, unitValueUsd: 24 },
    { warehouseId: warehouses["WH-CHI-01"], sku: "SKU-MD-1003", itemName: "Temperature-Controlled Crates", category: "Cold Chain", quantity: 14, unit: "crates", reorderLevel: 25, unitValueUsd: 380 },
    { warehouseId: warehouses["WH-DAL-02"], sku: "SKU-AU-2001", itemName: "EV Charging Modules", category: "Automotive", quantity: 260, unit: "units", reorderLevel: 40, unitValueUsd: 620 },
    { warehouseId: warehouses["WH-DAL-02"], sku: "SKU-HG-2002", itemName: "Modular Furniture Kits", category: "Home Goods", quantity: 540, unit: "kits", reorderLevel: 100, unitValueUsd: 210 },
    { warehouseId: warehouses["WH-LAX-03"], sku: "SKU-EL-3001", itemName: "4K Display Panels", category: "Electronics", quantity: 680, unit: "units", reorderLevel: 120, unitValueUsd: 310 },
    { warehouseId: warehouses["WH-LAX-03"], sku: "SKU-SP-3002", itemName: "Solar Inverter Units", category: "Energy", quantity: 18, unit: "units", reorderLevel: 30, unitValueUsd: 890 },
    { warehouseId: warehouses["WH-NYC-04"], sku: "SKU-MD-4001", itemName: "Sterile Diagnostic Kits", category: "Medical", quantity: 910, unit: "kits", reorderLevel: 150, unitValueUsd: 95 },
    { warehouseId: warehouses["WH-NYC-04"], sku: "SKU-AP-4002", itemName: "All-Weather Apparel Packs", category: "Apparel", quantity: 1120, unit: "packs", reorderLevel: 200, unitValueUsd: 65 },
    { warehouseId: warehouses["WH-ATL-05"], sku: "SKU-FD-5001", itemName: "Insulated Food Containers", category: "Cold Chain", quantity: 310, unit: "units", reorderLevel: 60, unitValueUsd: 78 },
  ];

  for (const item of inventoryData) {
    await prisma.inventory.upsert({
      where: { sku: item.sku },
      update: item,
      create: item,
    });
  }

  // 4. Vehicles
  const vehiclesData = [
    {
      registrationNumber: "FF-TRK-101",
      vehicleType: VehicleType.TRUCK,
      make: "Freightliner",
      model: "Cascadia 126",
      year: 2024,
      capacityKg: 18000,
      fuelType: FuelType.DIESEL,
      fuelLevelPct: 82,
      mileageKm: 42350,
      status: VehicleStatus.IN_USE,
      currentLat: 40.42,
      currentLng: -85.15,
      lastServiceDate: monthsAgo(2, 10),
      nextServiceDate: daysFromNow(45),
    },
    {
      registrationNumber: "FF-TRK-102",
      vehicleType: VehicleType.REFRIGERATED,
      make: "Volvo",
      model: "VNL 860 Reefer",
      year: 2023,
      capacityKg: 15500,
      fuelType: FuelType.DIESEL,
      fuelLevelPct: 68,
      mileageKm: 67890,
      status: VehicleStatus.IN_USE,
      currentLat: 35.12,
      currentLng: -90.04,
      lastServiceDate: monthsAgo(1, 20),
      nextServiceDate: daysFromNow(60),
    },
    {
      registrationNumber: "FF-VAN-201",
      vehicleType: VehicleType.CARGO_VAN,
      make: "Mercedes-Benz",
      model: "eSprinter 3500",
      year: 2025,
      capacityKg: 2800,
      fuelType: FuelType.ELECTRIC,
      fuelLevelPct: 91,
      mileageKm: 12400,
      status: VehicleStatus.IN_USE,
      currentLat: 34.48,
      currentLng: -117.12,
      lastServiceDate: monthsAgo(1, 5),
      nextServiceDate: daysFromNow(120),
    },
    {
      registrationNumber: "FF-TRL-301",
      vehicleType: VehicleType.TRAILER,
      make: "Kenworth",
      model: "T680 Next Gen",
      year: 2023,
      capacityKg: 22000,
      fuelType: FuelType.DIESEL,
      fuelLevelPct: 54,
      mileageKm: 88200,
      status: VehicleStatus.AVAILABLE,
      currentLat: 32.7767,
      currentLng: -96.797,
      lastServiceDate: monthsAgo(3, 12),
      nextServiceDate: daysFromNow(18),
    },
    {
      registrationNumber: "FF-VAN-202",
      vehicleType: VehicleType.VAN,
      make: "Ford",
      model: "E-Transit Cargo",
      year: 2024,
      capacityKg: 2100,
      fuelType: FuelType.ELECTRIC,
      fuelLevelPct: 76,
      mileageKm: 19300,
      status: VehicleStatus.AVAILABLE,
      currentLat: 40.7357,
      currentLng: -74.1724,
      lastServiceDate: monthsAgo(2, 18),
      nextServiceDate: daysFromNow(75),
    },
    {
      registrationNumber: "FF-TRK-103",
      vehicleType: VehicleType.TRUCK,
      make: "Peterbilt",
      model: "579 UltraLoft",
      year: 2022,
      capacityKg: 17500,
      fuelType: FuelType.HYBRID,
      fuelLevelPct: 35,
      mileageKm: 112400,
      status: VehicleStatus.MAINTENANCE,
      currentLat: 41.8781,
      currentLng: -87.6298,
      lastServiceDate: monthsAgo(4, 1),
      nextServiceDate: daysFromNow(2),
      notes: "Scheduled brake inspection and tire rotation",
    },
    {
      registrationNumber: "FF-VAN-203",
      vehicleType: VehicleType.CARGO_VAN,
      make: "Rivian",
      model: "EDV 700",
      year: 2025,
      capacityKg: 2400,
      fuelType: FuelType.ELECTRIC,
      fuelLevelPct: 88,
      mileageKm: 8200,
      status: VehicleStatus.AVAILABLE,
      currentLat: 33.749,
      currentLng: -84.388,
      lastServiceDate: monthsAgo(1, 14),
      nextServiceDate: daysFromNow(150),
    },
    {
      registrationNumber: "FF-BIK-401",
      vehicleType: VehicleType.BIKE,
      make: "Zero",
      model: "FXE Cargo",
      year: 2024,
      capacityKg: 120,
      fuelType: FuelType.ELECTRIC,
      fuelLevelPct: 95,
      mileageKm: 4100,
      status: VehicleStatus.AVAILABLE,
      currentLat: 40.7128,
      currentLng: -74.006,
      lastServiceDate: monthsAgo(1, 2),
      nextServiceDate: daysFromNow(90),
    },
  ];

  const vehicles: Record<string, string> = {};
  for (const v of vehiclesData) {
    const veh = await prisma.vehicle.upsert({
      where: { registrationNumber: v.registrationNumber },
      update: v,
      create: v,
    });
    vehicles[v.registrationNumber] = veh.id;
  }

  // 5. Drivers
  const driversData = [
    {
      userId: users["driver1@fleetflow.io"].id,
      licenseNumber: "IL-CDL-884920",
      licenseClass: "CDL-A",
      licenseExpiry: daysFromNow(420),
      experienceYears: 9,
      availability: DriverAvailability.ON_DUTY,
      rating: 4.9,
      totalDeliveries: 142,
      onTimeDeliveries: 138,
      currentLat: 40.42,
      currentLng: -85.15,
      address: "742 Oak Ridge Ave, Chicago, IL",
      emergencyContact: "+1-555-0911",
      assignedVehicleId: vehicles["FF-TRK-101"],
    },
    {
      userId: users["driver2@fleetflow.io"].id,
      licenseNumber: "GA-CDL-552103",
      licenseClass: "CDL-A",
      licenseExpiry: daysFromNow(310),
      experienceYears: 6,
      availability: DriverAvailability.ON_DUTY,
      rating: 4.8,
      totalDeliveries: 98,
      onTimeDeliveries: 93,
      currentLat: 35.12,
      currentLng: -90.04,
      address: "318 Pine St, Atlanta, GA",
      emergencyContact: "+1-555-0912",
      assignedVehicleId: vehicles["FF-TRK-102"],
    },
    {
      userId: users["driver3@fleetflow.io"].id,
      licenseNumber: "CA-CDL-771248",
      licenseClass: "CDL-B",
      licenseExpiry: daysFromNow(28),
      experienceYears: 5,
      availability: DriverAvailability.ON_DUTY,
      rating: 4.7,
      totalDeliveries: 76,
      onTimeDeliveries: 70,
      currentLat: 34.48,
      currentLng: -117.12,
      address: "955 Harbor Rd, Los Angeles, CA",
      emergencyContact: "+1-555-0913",
      assignedVehicleId: vehicles["FF-VAN-201"],
    },
    {
      userId: users["driver4@fleetflow.io"].id,
      licenseNumber: "NY-CDL-339812",
      licenseClass: "CDL-B",
      licenseExpiry: daysFromNow(540),
      experienceYears: 4,
      availability: DriverAvailability.AVAILABLE,
      rating: 4.95,
      totalDeliveries: 64,
      onTimeDeliveries: 63,
      currentLat: 40.7357,
      currentLng: -74.1724,
      address: "212 Liberty Blvd, New York, NY",
      emergencyContact: "+1-555-0914",
      assignedVehicleId: vehicles["FF-VAN-202"],
    },
    {
      userId: users["driver5@fleetflow.io"].id,
      licenseNumber: "TX-CDL-664215",
      licenseClass: "CDL-A",
      licenseExpiry: daysFromNow(180),
      experienceYears: 11,
      availability: DriverAvailability.AVAILABLE,
      rating: 4.85,
      totalDeliveries: 185,
      onTimeDeliveries: 176,
      currentLat: 32.7767,
      currentLng: -96.797,
      address: "880 Commerce St, Dallas, TX",
      emergencyContact: "+1-555-0915",
      assignedVehicleId: vehicles["FF-TRL-301"],
    },
  ];

  const drivers: Record<string, string> = {};
  for (const d of driversData) {
    const drv = await prisma.driver.upsert({
      where: { userId: d.userId },
      update: d,
      create: d,
    });
    drivers[d.licenseNumber] = drv.id;
  }

  // 6. Routes
  const routesData = [
    {
      code: "RT-CHI-NYC",
      name: "Midwest to Northeast Express",
      originName: "Chicago, IL",
      originLat: 41.8781,
      originLng: -87.6298,
      destinationName: "Newark, NJ",
      destinationLat: 40.7357,
      destinationLng: -74.1724,
      distanceKm: 1268,
      estimatedMinutes: 760,
      waypoints: [
        { lat: 41.8781, lng: -87.6298, name: "Chicago Hub" },
        { lat: 41.4993, lng: -81.6944, name: "Cleveland Relay" },
        { lat: 40.7357, lng: -74.1724, name: "Newark Depot" },
      ],
      status: RouteStatus.ACTIVE,
      driverId: drivers["IL-CDL-884920"],
      vehicleId: vehicles["FF-TRK-101"],
      startedAt: daysFromNow(-1),
    },
    {
      code: "RT-DAL-ATL",
      name: "Southern Cold Chain Corridor",
      originName: "Dallas, TX",
      originLat: 32.7767,
      originLng: -96.797,
      destinationName: "Atlanta, GA",
      destinationLat: 33.749,
      destinationLng: -84.388,
      distanceKm: 1255,
      estimatedMinutes: 740,
      waypoints: [
        { lat: 32.7767, lng: -96.797, name: "Dallas Center" },
        { lat: 32.2988, lng: -90.1848, name: "Jackson Stop" },
        { lat: 33.749, lng: -84.388, name: "Atlanta Terminal" },
      ],
      status: RouteStatus.ACTIVE,
      driverId: drivers["GA-CDL-552103"],
      vehicleId: vehicles["FF-TRK-102"],
      startedAt: daysFromNow(-1),
    },
    {
      code: "RT-LAX-PHX",
      name: "Pacific Desert Shuttle",
      originName: "Los Angeles, CA",
      originLat: 34.0522,
      originLng: -118.2437,
      destinationName: "Phoenix, AZ",
      destinationLat: 33.4484,
      destinationLng: -112.074,
      distanceKm: 598,
      estimatedMinutes: 350,
      waypoints: [
        { lat: 34.0522, lng: -118.2437, name: "Los Angeles Port" },
        { lat: 33.8303, lng: -116.5453, name: "Palm Springs" },
        { lat: 33.4484, lng: -112.074, name: "Phoenix" },
      ],
      status: RouteStatus.ACTIVE,
      driverId: drivers["CA-CDL-771248"],
      vehicleId: vehicles["FF-VAN-201"],
      startedAt: daysFromNow(0),
    },
    {
      code: "RT-NYC-BOS",
      name: "I-95 Northeast Loop",
      originName: "Newark, NJ",
      originLat: 40.7357,
      originLng: -74.1724,
      destinationName: "Boston, MA",
      destinationLat: 42.3601,
      destinationLng: -71.0589,
      distanceKm: 362,
      estimatedMinutes: 240,
      waypoints: [
        { lat: 40.7357, lng: -74.1724, name: "Newark Depot" },
        { lat: 41.3083, lng: -72.9279, name: "New Haven" },
        { lat: 42.3601, lng: -71.0589, name: "Boston" },
      ],
      status: RouteStatus.COMPLETED,
      driverId: drivers["NY-CDL-339812"],
      vehicleId: vehicles["FF-VAN-202"],
      startedAt: daysFromNow(-4),
      completedAt: daysFromNow(-3),
    },
  ];

  const routes: Record<string, string> = {};
  for (const r of routesData) {
    const rt = await prisma.route.upsert({
      where: { code: r.code },
      update: r,
      create: r,
    });
    routes[r.code] = rt.id;
  }

  // 7. Shipments (varied statuses & months for rich real analytics)
  const shipmentsData = [
    {
      trackingCode: "FF-2026-100001",
      customerId: users["customer@fleetflow.io"].id,
      createdById: users["manager@fleetflow.io"].id,
      driverId: drivers["IL-CDL-884920"],
      vehicleId: vehicles["FF-TRK-101"],
      routeId: routes["RT-CHI-NYC"],
      originWarehouseId: warehouses["WH-CHI-01"],
      destWarehouseId: warehouses["WH-NYC-04"],
      pickupAddress: "1450 Freight Pkwy, Chicago, IL",
      pickupCity: "Chicago",
      pickupLat: 41.8781,
      pickupLng: -87.6298,
      deliveryAddress: "550 Harbor Exchange, Newark, NJ",
      deliveryCity: "Newark",
      deliveryLat: 40.7357,
      deliveryLng: -74.1724,
      packageDescription: "42 pallets of industrial IoT sensors & controllers",
      weightKg: 3450,
      dimensions: "120x100x160 cm",
      priority: ShipmentPriority.URGENT,
      status: ShipmentStatus.IN_TRANSIT,
      estimatedDelivery: daysFromNow(1),
      priceUsd: 2450,
      createdAt: daysFromNow(-2),
    },
    {
      trackingCode: "FF-2026-100002",
      customerId: users["customer3@fleetflow.io"].id,
      createdById: users["manager@fleetflow.io"].id,
      driverId: drivers["GA-CDL-552103"],
      vehicleId: vehicles["FF-TRK-102"],
      routeId: routes["RT-DAL-ATL"],
      originWarehouseId: warehouses["WH-DAL-02"],
      destWarehouseId: warehouses["WH-ATL-05"],
      pickupAddress: "8800 Intermodal Way, Dallas, TX",
      pickupCity: "Dallas",
      pickupLat: 32.7767,
      pickupLng: -96.797,
      deliveryAddress: "2200 Peachtree St, Atlanta, GA",
      deliveryCity: "Atlanta",
      deliveryLat: 33.749,
      deliveryLng: -84.388,
      packageDescription: "Refrigerated diagnostic lab reagents (2-8°C)",
      weightKg: 1280,
      dimensions: "100x80x120 cm",
      priority: ShipmentPriority.HIGH,
      status: ShipmentStatus.IN_TRANSIT,
      estimatedDelivery: daysFromNow(1),
      priceUsd: 1890,
      createdAt: daysFromNow(-2),
    },
    {
      trackingCode: "FF-2026-100003",
      customerId: users["customer@fleetflow.io"].id,
      createdById: users["admin@fleetflow.io"].id,
      driverId: drivers["CA-CDL-771248"],
      vehicleId: vehicles["FF-VAN-201"],
      routeId: routes["RT-LAX-PHX"],
      originWarehouseId: warehouses["WH-LAX-03"],
      pickupAddress: "2900 Terminal Blvd, Los Angeles, CA",
      pickupCity: "Los Angeles",
      pickupLat: 34.0522,
      pickupLng: -118.2437,
      deliveryAddress: "400 E Van Buren St, Phoenix, AZ",
      deliveryCity: "Phoenix",
      deliveryLat: 33.4484,
      deliveryLng: -112.074,
      packageDescription: "4K commercial display panels (fragile)",
      weightKg: 920,
      dimensions: "180x90x140 cm",
      priority: ShipmentPriority.HIGH,
      status: ShipmentStatus.OUT_FOR_DELIVERY,
      estimatedDelivery: daysFromNow(0),
      priceUsd: 1120,
      createdAt: daysFromNow(-1),
    },
    {
      trackingCode: "FF-2026-100004",
      customerId: users["customer2@fleetflow.io"].id,
      createdById: users["customer2@fleetflow.io"].id,
      originWarehouseId: warehouses["WH-NYC-04"],
      pickupAddress: "550 Harbor Exchange, Newark, NJ",
      pickupCity: "Newark",
      pickupLat: 40.7357,
      pickupLng: -74.1724,
      deliveryAddress: "75 State St, Boston, MA",
      deliveryCity: "Boston",
      deliveryLat: 42.3601,
      deliveryLng: -71.0589,
      packageDescription: "Nordic modular oak shelving sets",
      weightKg: 640,
      dimensions: "140x60x90 cm",
      priority: ShipmentPriority.MEDIUM,
      status: ShipmentStatus.PENDING,
      estimatedDelivery: daysFromNow(4),
      priceUsd: 680,
      createdAt: daysFromNow(0),
    },
    {
      trackingCode: "FF-2026-100005",
      customerId: users["customer@fleetflow.io"].id,
      createdById: users["manager@fleetflow.io"].id,
      driverId: drivers["NY-CDL-339812"],
      vehicleId: vehicles["FF-VAN-202"],
      pickupAddress: "550 Harbor Exchange, Newark, NJ",
      pickupCity: "Newark",
      pickupLat: 40.7357,
      pickupLng: -74.1724,
      deliveryAddress: "1600 Market St, Philadelphia, PA",
      deliveryCity: "Philadelphia",
      deliveryLat: 39.9526,
      deliveryLng: -75.1652,
      packageDescription: "Server rack networking modules",
      weightKg: 480,
      dimensions: "100x80x110 cm",
      priority: ShipmentPriority.MEDIUM,
      status: ShipmentStatus.ASSIGNED,
      estimatedDelivery: daysFromNow(2),
      priceUsd: 540,
      createdAt: daysFromNow(-1),
    },
    {
      trackingCode: "FF-2026-100006",
      customerId: users["customer2@fleetflow.io"].id,
      createdById: users["manager@fleetflow.io"].id,
      driverId: drivers["TX-CDL-664215"],
      vehicleId: vehicles["FF-TRL-301"],
      pickupAddress: "8800 Intermodal Way, Dallas, TX",
      pickupCity: "Dallas",
      pickupLat: 32.7767,
      pickupLng: -96.797,
      deliveryAddress: "1200 Smith St, Houston, TX",
      deliveryCity: "Houston",
      deliveryLat: 29.7604,
      deliveryLng: -95.3698,
      packageDescription: "Retail showroom lighting fixtures",
      weightKg: 1120,
      dimensions: "150x100x100 cm",
      priority: ShipmentPriority.LOW,
      status: ShipmentStatus.PICKED_UP,
      estimatedDelivery: daysFromNow(2),
      priceUsd: 790,
      createdAt: daysFromNow(-1),
    },
    // Historical delivered shipments across last 6 months for analytics
    {
      trackingCode: "FF-2026-090001",
      customerId: users["customer@fleetflow.io"].id,
      driverId: drivers["IL-CDL-884920"],
      vehicleId: vehicles["FF-TRK-101"],
      originWarehouseId: warehouses["WH-CHI-01"],
      destWarehouseId: warehouses["WH-DAL-02"],
      pickupAddress: "1450 Freight Pkwy, Chicago, IL",
      pickupCity: "Chicago",
      pickupLat: 41.8781,
      pickupLng: -87.6298,
      deliveryAddress: "8800 Intermodal Way, Dallas, TX",
      deliveryCity: "Dallas",
      deliveryLat: 32.7767,
      deliveryLng: -96.797,
      packageDescription: "Industrial power inverters",
      weightKg: 4100,
      priority: ShipmentPriority.HIGH,
      status: ShipmentStatus.DELIVERED,
      estimatedDelivery: monthsAgo(0, 12),
      actualDelivery: monthsAgo(0, 12),
      priceUsd: 2150,
      createdAt: monthsAgo(0, 8),
    },
    {
      trackingCode: "FF-2026-090002",
      customerId: users["customer2@fleetflow.io"].id,
      driverId: drivers["NY-CDL-339812"],
      vehicleId: vehicles["FF-VAN-202"],
      routeId: routes["RT-NYC-BOS"],
      originWarehouseId: warehouses["WH-NYC-04"],
      pickupAddress: "550 Harbor Exchange, Newark, NJ",
      pickupCity: "Newark",
      pickupLat: 40.7357,
      pickupLng: -74.1724,
      deliveryAddress: "75 State St, Boston, MA",
      deliveryCity: "Boston",
      deliveryLat: 42.3601,
      deliveryLng: -71.0589,
      packageDescription: "Scandinavian office desk collection",
      weightKg: 890,
      priority: ShipmentPriority.MEDIUM,
      status: ShipmentStatus.DELIVERED,
      estimatedDelivery: monthsAgo(1, 22),
      actualDelivery: monthsAgo(1, 21),
      priceUsd: 980,
      createdAt: monthsAgo(1, 18),
    },
    {
      trackingCode: "FF-2026-090003",
      customerId: users["customer3@fleetflow.io"].id,
      driverId: drivers["GA-CDL-552103"],
      vehicleId: vehicles["FF-TRK-102"],
      originWarehouseId: warehouses["WH-ATL-05"],
      pickupAddress: "330 Airport Cargo Dr, Atlanta, GA",
      pickupCity: "Atlanta",
      pickupLat: 33.749,
      pickupLng: -84.388,
      deliveryAddress: "900 Biscayne Blvd, Miami, FL",
      deliveryCity: "Miami",
      deliveryLat: 25.7617,
      deliveryLng: -80.1918,
      packageDescription: "Medical imaging spare parts",
      weightKg: 1450,
      priority: ShipmentPriority.URGENT,
      status: ShipmentStatus.DELIVERED,
      estimatedDelivery: monthsAgo(1, 10),
      actualDelivery: monthsAgo(1, 10),
      priceUsd: 1740,
      createdAt: monthsAgo(1, 6),
    },
    {
      trackingCode: "FF-2026-090004",
      customerId: users["customer@fleetflow.io"].id,
      driverId: drivers["TX-CDL-664215"],
      vehicleId: vehicles["FF-TRL-301"],
      originWarehouseId: warehouses["WH-DAL-02"],
      destWarehouseId: warehouses["WH-LAX-03"],
      pickupAddress: "8800 Intermodal Way, Dallas, TX",
      pickupCity: "Dallas",
      pickupLat: 32.7767,
      pickupLng: -96.797,
      deliveryAddress: "2900 Terminal Blvd, Los Angeles, CA",
      deliveryCity: "Los Angeles",
      deliveryLat: 34.0522,
      deliveryLng: -118.2437,
      packageDescription: "EV charging station hardware batch",
      weightKg: 6200,
      priority: ShipmentPriority.HIGH,
      status: ShipmentStatus.DELIVERED,
      estimatedDelivery: monthsAgo(2, 18),
      actualDelivery: monthsAgo(2, 17),
      priceUsd: 3420,
      createdAt: monthsAgo(2, 12),
    },
    {
      trackingCode: "FF-2026-090005",
      customerId: users["customer2@fleetflow.io"].id,
      driverId: drivers["CA-CDL-771248"],
      vehicleId: vehicles["FF-VAN-201"],
      originWarehouseId: warehouses["WH-LAX-03"],
      pickupAddress: "2900 Terminal Blvd, Los Angeles, CA",
      pickupCity: "Los Angeles",
      pickupLat: 34.0522,
      pickupLng: -118.2437,
      deliveryAddress: "1500 Market St, San Francisco, CA",
      deliveryCity: "San Francisco",
      deliveryLat: 37.7749,
      deliveryLng: -122.4194,
      packageDescription: "Home automation display kits",
      weightKg: 760,
      priority: ShipmentPriority.MEDIUM,
      status: ShipmentStatus.DELIVERED,
      estimatedDelivery: monthsAgo(3, 20),
      actualDelivery: monthsAgo(3, 21),
      priceUsd: 1290,
      createdAt: monthsAgo(3, 15),
    },
    {
      trackingCode: "FF-2026-090006",
      customerId: users["customer3@fleetflow.io"].id,
      driverId: drivers["IL-CDL-884920"],
      vehicleId: vehicles["FF-TRK-101"],
      originWarehouseId: warehouses["WH-CHI-01"],
      pickupAddress: "1450 Freight Pkwy, Chicago, IL",
      pickupCity: "Chicago",
      pickupLat: 41.8781,
      pickupLng: -87.6298,
      deliveryAddress: "2200 Peachtree St, Atlanta, GA",
      deliveryCity: "Atlanta",
      deliveryLat: 33.749,
      deliveryLng: -84.388,
      packageDescription: "Sterile surgical supply pallets",
      weightKg: 3100,
      priority: ShipmentPriority.HIGH,
      status: ShipmentStatus.DELIVERED,
      estimatedDelivery: monthsAgo(4, 14),
      actualDelivery: monthsAgo(4, 14),
      priceUsd: 2680,
      createdAt: monthsAgo(4, 9),
    },
    {
      trackingCode: "FF-2026-090007",
      customerId: users["customer@fleetflow.io"].id,
      driverId: drivers["TX-CDL-664215"],
      vehicleId: vehicles["FF-TRL-301"],
      originWarehouseId: warehouses["WH-DAL-02"],
      pickupAddress: "8800 Intermodal Way, Dallas, TX",
      pickupCity: "Dallas",
      pickupLat: 32.7767,
      pickupLng: -96.797,
      deliveryAddress: "1700 Broadway, Denver, CO",
      deliveryCity: "Denver",
      deliveryLat: 39.7392,
      deliveryLng: -104.9903,
      packageDescription: "Solar panel mounting assemblies",
      weightKg: 5400,
      priority: ShipmentPriority.MEDIUM,
      status: ShipmentStatus.DELIVERED,
      estimatedDelivery: monthsAgo(5, 19),
      actualDelivery: monthsAgo(5, 19),
      priceUsd: 2950,
      createdAt: monthsAgo(5, 14),
    },
    {
      trackingCode: "FF-2026-090008",
      customerId: users["customer2@fleetflow.io"].id,
      pickupAddress: "1450 Freight Pkwy, Chicago, IL",
      pickupCity: "Chicago",
      pickupLat: 41.8781,
      pickupLng: -87.6298,
      deliveryAddress: "400 Nicollet Mall, Minneapolis, MN",
      deliveryCity: "Minneapolis",
      deliveryLat: 44.9778,
      deliveryLng: -93.265,
      packageDescription: "Cancelled seasonal fixture order",
      weightKg: 420,
      priority: ShipmentPriority.LOW,
      status: ShipmentStatus.CANCELLED,
      estimatedDelivery: monthsAgo(2, 5),
      priceUsd: 490,
      createdAt: monthsAgo(2, 1),
    },
  ];

  const seededShipments: Record<string, { id: string; trackingCode: string; driverId: string | null; vehicleId: string | null; status: ShipmentStatus; createdAt: Date }> = {};
  for (const s of shipmentsData) {
    const sh = await prisma.shipment.upsert({
      where: { trackingCode: s.trackingCode },
      update: {},
      create: s,
      select: { id: true, trackingCode: true, driverId: true, vehicleId: true, status: true, createdAt: true },
    });
    seededShipments[s.trackingCode] = sh;
  }

  // 8. Tracking events (only insert if none exist for that shipment)
  const trackingSeeds = [
    {
      code: "FF-2026-100001",
      events: [
        { status: ShipmentStatus.PICKED_UP, lat: 41.8781, lng: -87.6298, locationName: "Chicago Midwest Hub", speedKmh: 0, isSimulated: false, notes: "Loaded onto FF-TRK-101" },
        { status: ShipmentStatus.IN_TRANSIT, lat: 41.4993, lng: -84.12, locationName: "I-80 East, Toledo Corridor (Simulated GPS)", speedKmh: 84, isSimulated: true, notes: "Cruising on schedule" },
        { status: ShipmentStatus.IN_TRANSIT, lat: 40.42, lng: -81.15, locationName: "Near Canton, OH (Simulated GPS)", speedKmh: 78, isSimulated: true, notes: "Simulated GPS checkpoint" },
      ],
    },
    {
      code: "FF-2026-100002",
      events: [
        { status: ShipmentStatus.PICKED_UP, lat: 32.7767, lng: -96.797, locationName: "Dallas Distribution Center", speedKmh: 0, isSimulated: false, notes: "Reefer temp verified at 4°C" },
        { status: ShipmentStatus.IN_TRANSIT, lat: 35.12, lng: -90.04, locationName: "Memphis Freight Interchange (Simulated GPS)", speedKmh: 72, isSimulated: true, notes: "Cold chain nominal at 3.8°C" },
      ],
    },
    {
      code: "FF-2026-100003",
      events: [
        { status: ShipmentStatus.PICKED_UP, lat: 34.0522, lng: -118.2437, locationName: "Los Angeles Port", speedKmh: 0, isSimulated: false, notes: "Fragile seals verified" },
        { status: ShipmentStatus.IN_TRANSIT, lat: 34.48, lng: -115.62, locationName: "I-10 East, Desert Center (Simulated GPS)", speedKmh: 86, isSimulated: true, notes: "On time" },
        { status: ShipmentStatus.OUT_FOR_DELIVERY, lat: 33.62, lng: -112.24, locationName: "Phoenix Metro Approach (Simulated GPS)", speedKmh: 38, isSimulated: true, notes: "Final mile delivery started" },
      ],
    },
  ];

  for (const ts of trackingSeeds) {
    const sh = seededShipments[ts.code];
    if (!sh) continue;
    const existingCount = await prisma.shipmentTracking.count({ where: { shipmentId: sh.id } });
    if (existingCount === 0) {
      for (let i = 0; i < ts.events.length; i++) {
        const ev = ts.events[i];
        await prisma.shipmentTracking.create({
          data: {
            shipmentId: sh.id,
            status: ev.status,
            latitude: ev.lat,
            longitude: ev.lng,
            locationName: ev.locationName,
            speedKmh: ev.speedKmh,
            heading: 90,
            notes: ev.notes,
            isSimulated: ev.isSimulated,
            recordedAt: new Date(Date.now() - (ts.events.length - i) * 3600 * 1000 * 4),
          },
        });
      }
    }
  }

  // 9. Delivery records for assigned/delivered shipments
  for (const code of ["FF-2026-100001", "FF-2026-100002", "FF-2026-100003", "FF-2026-100005", "FF-2026-100006", "FF-2026-090001", "FF-2026-090002", "FF-2026-090003", "FF-2026-090004", "FF-2026-090005", "FF-2026-090006", "FF-2026-090007"]) {
    const sh = seededShipments[code];
    if (!sh || !sh.driverId) continue;
    const isDelivered = sh.status === ShipmentStatus.DELIVERED;
    await prisma.delivery.upsert({
      where: { shipmentId: sh.id },
      update: {},
      create: {
        shipmentId: sh.id,
        driverId: sh.driverId,
        vehicleId: sh.vehicleId,
        assignedAt: sh.createdAt,
        pickedUpAt: sh.status !== ShipmentStatus.ASSIGNED ? sh.createdAt : null,
        deliveredAt: isDelivered ? daysFromNow(-5) : null,
        recipientName: isDelivered ? "Receiving Dock Manager" : null,
        proofNotes: isDelivered ? "Signed POD received and scanned" : null,
        rating: isDelivered ? 4.8 : null,
        isOnTime: isDelivered ? code !== "FF-2026-090005" : null,
      },
    });
  }

  // 10. Maintenance Records
  const maintCount = await prisma.maintenance.count();
  if (maintCount === 0) {
    await prisma.maintenance.createMany({
      data: [
        {
          vehicleId: vehicles["FF-TRK-103"],
          type: MaintenanceType.BRAKE_INSPECTION,
          description: "Full hydraulic brake pad replacement and rotor calibration",
          costUsd: 1480,
          serviceProvider: "Midwest Heavy Truck Service",
          status: MaintenanceStatus.IN_PROGRESS,
          scheduledDate: daysFromNow(0),
          odometerKm: 112400,
        },
        {
          vehicleId: vehicles["FF-TRL-301"],
          type: MaintenanceType.ROUTINE_SERVICE,
          description: "90,000 km scheduled preventive maintenance",
          costUsd: 890,
          serviceProvider: "Dallas Fleet Care",
          status: MaintenanceStatus.SCHEDULED,
          scheduledDate: daysFromNow(14),
          odometerKm: 88200,
        },
        {
          vehicleId: vehicles["FF-VAN-201"],
          type: MaintenanceType.BATTERY_CHECK,
          description: "High-voltage battery cell diagnostics and software update",
          costUsd: 320,
          serviceProvider: "Mercedes Commercial EV",
          status: MaintenanceStatus.COMPLETED,
          scheduledDate: monthsAgo(1, 5),
          completedDate: monthsAgo(1, 5),
          odometerKm: 11200,
        },
        {
          vehicleId: vehicles["FF-TRK-101"],
          type: MaintenanceType.OIL_CHANGE,
          description: "Synthetic diesel oil and dual filter service",
          costUsd: 460,
          serviceProvider: "Freightliner Authorized Center",
          status: MaintenanceStatus.COMPLETED,
          scheduledDate: monthsAgo(2, 10),
          completedDate: monthsAgo(2, 10),
          odometerKm: 39800,
        },
      ],
    });
  }

  // 11. Notifications
  const notifCount = await prisma.notification.count();
  if (notifCount === 0) {
    await prisma.notification.createMany({
      data: [
        {
          userId: users["admin@fleetflow.io"].id,
          title: "Low inventory alert",
          message: "SKU-MD-1003 (Temperature-Controlled Crates) is below reorder level in Chicago Hub.",
          type: NotificationType.WARNING,
          link: "/warehouses",
        },
        {
          userId: users["admin@fleetflow.io"].id,
          title: "Vehicle maintenance in progress",
          message: "FF-TRK-103 is currently undergoing brake inspection.",
          type: NotificationType.INFO,
          link: "/vehicles",
        },
        {
          userId: users["manager@fleetflow.io"].id,
          title: "Driver license expiring soon",
          message: "Carlos Mendez (CA-CDL-771248) license expires in 28 days.",
          type: NotificationType.ALERT,
          link: "/drivers",
        },
        {
          userId: users["customer@fleetflow.io"].id,
          title: "Shipment out for delivery",
          message: "Your shipment FF-2026-100003 is out for delivery in Phoenix.",
          type: NotificationType.SUCCESS,
          link: `/shipments/${seededShipments["FF-2026-100003"].id}`,
        },
        {
          userId: users["driver1@fleetflow.io"].id,
          title: "Route active",
          message: "RT-CHI-NYC assigned with urgent shipment FF-2026-100001.",
          type: NotificationType.INFO,
          link: "/driver-portal",
        },
      ],
    });
  }

  // 12. Feedback
  const fbCount = await prisma.feedback.count();
  if (fbCount === 0) {
    await prisma.feedback.createMany({
      data: [
        {
          userId: users["customer@fleetflow.io"].id,
          shipmentId: seededShipments["FF-2026-090001"].id,
          rating: 5,
          category: FeedbackCategory.DELIVERY_SPEED,
          comment: "Arrived right on schedule with real-time tracking updates throughout the corridor.",
          status: FeedbackStatus.RESOLVED,
          response: "Thank you Sophia! We appreciate your partnership.",
        },
        {
          userId: users["customer2@fleetflow.io"].id,
          shipmentId: seededShipments["FF-2026-090002"].id,
          rating: 5,
          category: FeedbackCategory.DRIVER_SERVICE,
          comment: "Hannah was extremely courteous and handled unloading smoothly.",
          status: FeedbackStatus.OPEN,
        },
        {
          userId: users["customer3@fleetflow.io"].id,
          shipmentId: seededShipments["FF-2026-090003"].id,
          rating: 4,
          category: FeedbackCategory.TRACKING,
          comment: "Great cold-chain transparency; would love hourly temp graph exports in future updates.",
          status: FeedbackStatus.REVIEWED,
          response: "Logged as a roadmap enhancement with our telemetry team.",
        },
      ],
    });
  }

  // 13. Activity Logs
  const logCount = await prisma.activityLog.count();
  if (logCount === 0) {
    await prisma.activityLog.createMany({
      data: [
        {
          userId: users["superadmin@fleetflow.io"].id,
          action: "SYSTEM_SEED",
          entity: "System",
          details: { message: "Initial FleetFlow enterprise dataset initialized" },
        },
        {
          userId: users["manager@fleetflow.io"].id,
          action: "ASSIGN_SHIPMENT",
          entity: "Shipment",
          entityId: seededShipments["FF-2026-100001"].id,
          details: { trackingCode: "FF-2026-100001", driver: "Liam O'Connor", vehicle: "FF-TRK-101" },
        },
        {
          userId: users["admin@fleetflow.io"].id,
          action: "CREATE_MAINTENANCE",
          entity: "Maintenance",
          details: { vehicle: "FF-TRK-103", type: "BRAKE_INSPECTION" },
        },
      ],
    });
  }

  console.log("FleetFlow seed complete!");
  console.log(`Default password for seeded accounts: ${defaultPassword}`);
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
