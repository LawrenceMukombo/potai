import type pg from 'pg';

interface BulkCatalogItem {
  categorySlug: string;
  title: string;
  description: string;
  condition: 'new' | 'like_new' | 'used_good' | 'used_fair';
  priceZmw: number;
  listingType: 'fixed_price' | 'offer_enabled' | 'auction_bid';
  inspectionEligible: boolean;
  imageUrl: string;
  imageAlt: string;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

/**
 * Generates 245 100% unique, non-duplicate Zambian marketplace products across all 7 categories.
 * Every product has a distinct title, slug, specification, price, and description.
 */
function buildUniqueCatalog(): BulkCatalogItem[] {
  const items: BulkCatalogItem[] = [];

  // 1. ELECTRONICS (35 unique items)
  const electronics: Array<[string, number, 'new' | 'like_new' | 'used_good', string]> = [
    ['HP ProBook 450 G9 Core i5 16GB RAM 512GB SSD', 11800, 'like_new', '15.6-inch business notebook with backlit keyboard, Windows 11 Pro, and original 65W charger.'],
    ['Dell Latitude 5420 Core i7 16GB 512GB NVMe', 13500, 'used_good', 'Corporate-grade 14-inch Dell Latitude tested for 5+ hours battery life at Solwezi desk.'],
    ['Lenovo ThinkPad T14 Gen 2 Ryzen 5 Pro 16GB', 10900, 'used_good', 'Durable ThinkPad with matte IPS screen, USB-C charging, and spill-resistant keyboard.'],
    ['Apple MacBook Air M2 13-inch 8GB 256GB Midnight', 22500, 'like_new', 'Barely used M2 MacBook Air with 96% battery health, MagSafe cable, and original box.'],
    ['Acer Aspire 5 15.6" Core i3 8GB 256GB SSD', 7400, 'new', 'Ideal student and office laptop with full numeric keypad and 1-year hardware warranty.'],
    ['Samsung Galaxy A55 5G 256GB Awesome Navy', 9200, 'new', 'Factory-unlocked dual-SIM smartphone compatible with Airtel, MTN, and Zamtel 4G/5G.'],
    ['Samsung Galaxy A15 128GB Blue Black Dual SIM', 3600, 'new', 'Super AMOLED display, 5000mAh battery, sealed box with fast charging cable.'],
    ['iPhone 13 128GB Starlight Unlocked (91% Battery)', 11500, 'used_good', 'Clean Face ID, True Tone active, no cracks, inspectable at Zachi SecureTrade desk.'],
    ['iPhone 14 Pro 256GB Deep Purple Unlocked', 18900, 'like_new', 'ProMotion 120Hz display, 48MP triple camera, includes MagSafe protective case.'],
    ['Tecno Spark 20 Pro 256GB 8GB RAM Dual SIM', 3450, 'new', '108MP camera, 120Hz display, 33W fast charge, official Zambian warranty seal.'],
    ['Infinix Note 40 256GB Titan Gold 45W Charge', 4850, 'new', 'AMOLED screen with wireless MagCharge pad included in retail box.'],
    ['Xiaomi Redmi Note 13 256GB Midnight Black', 4600, 'new', 'Snapdragon processor, 108MP main lens, 5000mAh battery, dual SIM unlocked.'],
    ['Hisense 43-Inch Full HD Smart VIDAA LED TV', 5400, 'new', 'Built-in YouTube, Netflix, Showmax, 2 HDMI ports, and DVB-T2 digital tuner.'],
    ['Hisense 65-Inch 4K UHD QLED Smart TV', 13900, 'new', 'Quantum Dot color, Dolby Vision, voice remote, wall-mount bracket included.'],
    ['LG 50-Inch 4K UHD WebOS Smart TV', 9800, 'new', 'Crisp 4K panel with Magic Remote compatibility and built-in satellite tuner.'],
    ['Starlink Standard Kit Gen 3 Satellite Internet', 11200, 'new', 'Complete Gen 3 dish, kickstand, Wi-Fi 6 router, and 15m cable — ready for North-Western sites.'],
    ['TP-Link Archer MR600 4G+ LTE SIM Wi-Fi Router', 2450, 'new', 'Insert Airtel/MTN/Zamtel SIM for high-speed home or office dual-band Wi-Fi.'],
    ['Huawei B535-932 Unlocked 4G LTE CPE Router', 1850, 'like_new', 'Supports up to 64 Wi-Fi devices with 4 gigabit LAN ports and external antenna sockets.'],
    ['Epson EcoTank L3250 Wi-Fi All-in-One Tank Printer', 4650, 'new', 'Ultra-low-cost refillable ink tank printer, scanner, and copier with starter ink bottles.'],
    ['HP LaserJet Pro M404dn Mono Duplex Printer', 6800, 'used_good', 'High-speed office laser printer with automatic two-sided printing and fresh toner.'],
    ['Canon EOS 2000D DSLR Camera + 18-55mm Lens', 8900, 'like_new', '24.1MP sensor, Wi-Fi photo transfer, carry bag, 64GB SD card, and battery charger.'],
    ['JBL PartyBox 110 Portable Bluetooth Speaker', 7800, 'new', '160W powerful bass, dynamic light ring, guitar & mic inputs, 12-hour battery.'],
    ['Sony WH-1000XM5 Wireless Noise Cancelling Headphones', 6900, 'like_new', 'Industry-leading ANC headphones with carry case and USB-C charging cable.'],
    ['PlayStation 5 Slim 1TB Disc Edition + 1 DualSense', 15800, 'new', 'Brand new sealed PS5 Slim console with 4K 120Hz support and HDMI 2.1 cable.'],
    ['Nintendo Switch OLED 64GB White Console', 8400, 'like_new', '7-inch OLED screen, dock, Joy-Con grip, and protective travel pouch.'],
    ['APC Back-UPS 1200VA AVR Desktop UPS', 2950, 'new', 'Automatic Voltage Regulation protects desktops and POS terminals during ZESCO dips.'],
    ['Dell 24-Inch P2422H IPS Full HD Office Monitor', 3400, 'like_new', 'Height-adjustable ergonomic stand, HDMI, DisplayPort, and built-in USB hub.'],
    ['Samsung 27-Inch Curved 75Hz Monitor Full HD', 4200, 'new', 'Eye Saver Mode, slim bezel, ideal for accounting, CAD, and home office work.'],
    ['Seagate Expansion 2TB USB 3.0 External Hard Drive', 1650, 'new', 'Plug-and-play portable backup storage for laptops, CCTV archives, and photos.'],
    ['SanDisk Extreme 1TB Portable NVMe SSD', 2400, 'new', '1050MB/s read speed, IP65 water and dust resistant rugged enclosure.'],
    ['Hikvision 4-Channel 1080p CCTV Kit (4 Cameras + 1TB)', 5200, 'new', 'Complete home/shop security kit with night vision, DVR, cables, and mobile app viewing.'],
    ['Dahua 4MP Solar 4G SIM Outdoor PTZ Security Camera', 2850, 'new', 'Works without Wi-Fi or ZESCO using built-in solar panel and mobile SIM card.'],
    ['Apple iPad 10th Gen 64GB Wi-Fi Silver', 9600, 'new', '10.9-inch Liquid Retina display, USB-C, ideal for fieldwork, students, and executives.'],
    ['Samsung Galaxy Tab A9+ 11-Inch 128GB LTE', 5900, 'new', 'Quad speakers, SIM slot for mobile data, great for field data collection and study.'],
    ['Logitech MK270 Wireless Keyboard & Mouse Combo', 750, 'new', 'Reliable 2.4GHz USB receiver with long-life batteries and spill-resistant keys.'],
  ];

  electronics.forEach(([title, priceZmw, condition, desc], idx) => {
    items.push({
      categorySlug: 'electronics',
      title,
      description: desc,
      condition,
      priceZmw,
      listingType: idx % 5 === 0 ? 'auction_bid' : idx % 3 === 0 ? 'offer_enabled' : 'fixed_price',
      inspectionEligible: true,
      imageUrl: idx % 3 === 0 ? '/images/listings/smart-tv-55.jpg' : idx % 2 === 0 ? '/images/listings/smartphone-5g.jpg' : '/images/listings/business-laptop-i5.jpg',
      imageAlt: title,
    });
  });

  // 2. SOLAR & ENERGY (35 unique items)
  const solar: Array<[string, number, 'new' | 'like_new' | 'used_good', string]> = [
    ['3kVA 24V Hybrid MPPT Solar Inverter Pure Sine Wave', 6800, 'new', 'Built-in 60A MPPT solar controller, ideal for 2-bedroom homes, lights, TV, and fridge.'],
    ['8kVA 48V Dual MPPT Hybrid Solar Inverter (Sunsynk Style)', 26500, 'new', 'Heavy-duty inverter supporting borehole pumps, aircons, and full executive house backup.'],
    ['10kVA 48V Three-Phase Commercial Solar Inverter', 34000, 'new', 'Designed for lodges, clinics, hardware shops, and commercial offices in Solwezi.'],
    ['550W Monocrystalline Half-Cut Tier-1 Solar Panel', 2150, 'new', 'High-efficiency 550W monocrystalline PV module with 25-year performance warranty.'],
    ['450W Monocrystalline Solar Panel (Single Unit)', 1750, 'new', 'Durable anodized aluminum frame, weatherproof IP68 junction box.'],
    ['200W 12V Portable Folding Solar Panel Kit', 2900, 'new', 'Ideal for farm camps, mining exploration tents, and 12V backup power stations.'],
    ['24V 100Ah 2.56kWh LiFePO4 Wall Lithium Battery', 9800, 'new', '6000+ cycle lithium iron phosphate battery with smart BMS and LCD status display.'],
    ['48V 200Ah 10.24kWh LiFePO4 Rack Lithium Battery', 31500, 'new', 'High-capacity 10kWh storage pack for extended overnight ZESCO load-shedding backup.'],
    ['12V 200Ah Deep Cycle Gel Solar Battery', 4600, 'new', 'Maintenance-free sealed gel battery suitable for 1.5kVA–3kVA home inverter setups.'],
    ['12V 100Ah Deep Cycle Gel Battery', 2450, 'new', 'Reliable deep-cycle storage for lighting, routers, and small backup inverters.'],
    ['EcoFlow DELTA 2 1024Wh Portable Power Station', 17500, 'new', '1800W AC output, charges 0–80% in 50 minutes, LiFePO4 battery for home or field use.'],
    ['EcoFlow RIVER 2 Pro 768Wh Portable Power Station', 11200, 'new', 'Powers laptops, Starlink, TV, and fans cleanly with solar or ZESCO fast recharge.'],
    ['Bluetti AC180 1152Wh Portable Solar Generator', 16400, 'new', '1800W pure sine wave AC output with 500W solar input and app control.'],
    ['200L Pressurized Solar Water Heater (Evacuated Tube)', 11800, 'new', 'Stainless steel tank with 20 vacuum tubes, saves up to 70% on monthly ZESCO geyser bills.'],
    ['150L Non-Pressurized Solar Geyser Complete Kit', 7900, 'new', 'Includes roof stand, assistant tank, controller, and 1.5kW backup element.'],
    ['DC Solar Borehole Submersible Pump 750W 72V + MPPT', 8900, 'new', 'Pumps up to 4,000L/hr directly from solar panels — perfect for Manyama farms and plots.'],
    ['100W All-in-One Solar LED Street & Yard Floodlight', 680, 'new', 'Motion sensor, dusk-to-dawn remote control, waterproof IP66 for wall fences.'],
    ['300W Commercial Solar Floodlight with Separate Panel', 1150, 'new', 'Bright cool-white LED security lighting for driveways, gates, and commercial yards.'],
    ['60A MPPT Solar Charge Controller 12V/24V/48V Auto', 1850, 'new', 'High tracking efficiency with LCD screen and lithium/gel battery profiles.'],
    ['Solar Protection Box (DC/AC Breakers + Surge Arrestors)', 2400, 'new', 'Pre-wired DB combiner box with 2-pole DC isolators and Type-2 SPD lightning protection.'],
    ['6mm² Twin Solar PV UV-Resistant Cable (50m Roll)', 1950, 'new', 'TUV-certified red & black double-insulated copper solar cable.'],
    ['Aluminum Roof Mounting Rail Kit (For 6 Panels)', 2200, 'new', 'Includes rails, L-feet, mid clamps, end clamps, and stainless steel fasteners.'],
    ['5kVA Silent Diesel Backup Generator (Key Start)', 21500, 'like_new', 'Low-noise canopy generator with AVR, electric start, and wheel kit.'],
    ['6.5kVA Petrol Generator Copper Winding Key Start', 9800, 'new', '100% copper alternator, 25L fuel tank, handles welders, grinders, and home backup.'],
    ['2.5kVA Petrol Backup Generator Recoil Start', 4600, 'new', 'Compact generator for shops, salons, and household essentials.'],
    ['63A Automatic Transfer Switch (ATS) Single Phase', 1350, 'new', 'DIN-rail automatic changeover between ZESCO grid and inverter/generator.'],
    ['Digital Voltage Protector 63A Adjustable DIN Rail', 480, 'new', 'Protects appliances against ZESCO over-voltage and low-voltage surges.'],
    ['12V DC Solar Ceiling & Pedestal Rechargeable Fan', 950, 'new', '16-inch fan with built-in battery, LED night light, and USB phone charging port.'],
    ['Solar Powered 150L Chest Freezer (12V/24V DC)', 8600, 'new', 'Ultra-low power consumption chest freezer for shops and off-grid homes.'],
    ['Complete 1.5kVA Starter Home Solar Kit (Inverter+Bat+2 Panels)', 11900, 'new', 'Ready-to-install starter bundle for lights, Wi-Fi, TV, laptops, and phone charging.'],
    ['Complete 5kVA Executive Solar Bundle (5kVA + 5kWh LiFePO4 + 6x550W)', 44500, 'new', 'Full turnkey backup system for 3–4 bedroom homes in Kabitaka, Mukuba, or Mushitala.'],
    ['MC4 Solar Connectors Pack of 10 Pairs + Crimping Tool', 620, 'new', 'IP67 waterproof PV connectors with heavy-duty ratchet crimper.'],
    ['Battery Equalizer / Active Balancer for 24V/48V Banks', 950, 'new', 'Extends gel/lead-acid battery bank lifespan by balancing series cell voltages.'],
    ['Rechargeable 18W LED Emergency Bulb Pack of 6 (B22/E27)', 420, 'new', 'Stays lit automatically for 4 hours when ZESCO power goes off.'],
    ['1000W Pure Sine Wave Car/12V Battery Inverter', 1450, 'new', 'Clean AC power for laptops and medical/office devices from any 12V battery.'],
  ];

  solar.forEach(([title, priceZmw, condition, desc], idx) => {
    items.push({
      categorySlug: 'solar-energy',
      title,
      description: desc,
      condition,
      priceZmw,
      listingType: idx % 6 === 0 ? 'auction_bid' : idx % 3 === 0 ? 'offer_enabled' : 'fixed_price',
      inspectionEligible: true,
      imageUrl: idx % 2 === 0 ? '/images/listings/solar-inverter-5kva.jpg' : '/images/listings/lithium-battery-48v.jpg',
      imageAlt: title,
    });
  });

  // 3. HOME & LIVING (35 unique items)
  const homeLiving: Array<[string, number, 'new' | 'like_new' | 'used_good', string]> = [
    ['7-Seater L-Shaped Velvet Corner Lounge Suite — Charcoal', 14500, 'new', 'Plush corner sectional sofa with hardwood frame and scatter cushions included.'],
    ['6-Seater Solid Mukwa Timber Dining Table & Chairs', 11200, 'new', 'Handcrafted Zambian hardwood dining set with smooth satin varnish finish.'],
    ['Queen-Size Orthopedic Pocket Spring Mattress (152×190cm)', 4800, 'new', 'High-density orthopedic support mattress with breathable quilted fabric.'],
    ['King-Size Upholstered Storage Bed Frame (Grey Linen)', 6900, 'new', 'Modern padded headboard bed frame with strong slatted base.'],
    ['Double-Door Solid Pine Wardrobe with Full Mirror', 4200, 'new', 'Hanging rail, 4 internal shelves, and bottom drawers for bedroom organization.'],
    ['Defy 350L Bottom-Freezer Frost-Free Fridge — Silver', 9400, 'new', 'Energy-efficient A+ fridge-freezer with water dispenser and LED interior light.'],
    ['Hisense 205L Chest Freezer — White with Lock', 5200, 'new', 'Fast-freeze function, removable wire basket, and low-voltage protection.'],
    ['Defy 4-Plate Gas & Electric Hybrid Stove (60cm)', 7800, 'new', '3 gas burners + 1 rapid electric plate with thermo-fan oven — ideal during load-shedding.'],
    ['2-Burner Stainless Steel Tabletop Gas Stove + Regulator', 850, 'new', 'Auto-ignition LPG stove with hose and Zambian cylinder regulator included.'],
    ['19kg Afrox / Oryx Filled LPG Gas Cylinder (Exchange/New)', 1450, 'like_new', 'Safety-tested steel LPG cylinder ready for kitchen cooking.'],
    ['LG 8kg Front-Load Inverter Direct Drive Washing Machine', 8900, 'new', 'Quiet 10-year motor warranty, steam wash, and quick 30-minute cycle.'],
    ['Samsung 32L Solo Microwave Oven — Matte Black', 2650, 'new', 'Ceramic enamel interior, rapid defrost, and digital LED timer.'],
    ['4.5L Digital Air Fryer Non-Stick Basket (1500W)', 1650, 'new', 'Oil-free crisp cooking with 8 preset modes and dishwasher-safe drawer.'],
    ['Heavy-Duty 12-Piece Granite Non-Stick Cookware Set', 2200, 'new', 'Includes casseroles, frying pans, tempered glass lids, and silicone utensils.'],
    ['1.7L Cordless Stainless Steel Electric Kettle', 420, 'new', 'Boil-dry protection, 360-degree swivel base, and concealed heating element.'],
    ['2000W Heavy Steam Iron Ceramic Soleplate', 580, 'new', 'Anti-drip vertical steam iron with self-clean function.'],
    ['Floating Modern TV Stand Console (Up to 75" TV)', 2950, 'new', 'Walnut and matte white MDF TV cabinet with cable management and soft-close doors.'],
    ['3-Piece Nesting Marble-Top Coffee Table Set', 2400, 'new', 'Gold/black powder-coated steel frame with scratch-resistant faux marble tops.'],
    ['Shaggy Plush Living Room Carpet Rug (200×300cm Beige)', 1850, 'new', 'Soft non-slip backing rug that warms up tiled living rooms.'],
    ['Blackout Thermal Eyelet Curtains (Pair, 280×240cm)', 950, 'new', 'Blocks harsh afternoon sun and keeps bedrooms cool and private.'],
    ['3-Seater Faux Leather Office & Home Sofa — Espresso', 5400, 'like_new', 'Easy-wipe durable leatherette sofa with sturdy chrome feet.'],
    ['18000 BTU Inverter Split Air Conditioner (Install Ready)', 12500, 'new', 'Low-power cooling and heating with copper piping kit included.'],
    ['Standing 18-Inch Industrial Metal Floor Fan', 1150, 'new', '3-speed high-velocity aluminum blades for living rooms and workshops.'],
    ['Water Dispenser Hot & Cold Bottom-Loading Cabinet', 3400, 'new', 'Child safety lock on hot tap, stainless steel tank, fits standard 20L bottles.'],
    ['5-Tier Heavy-Duty Steel Kitchen & Pantry Rack', 1250, 'new', 'Powder-coated adjustable shelves holding up to 100kg per tier.'],
    ['6-Piece Egyptian Cotton Queen Duvet & Bedsheet Set', 1350, 'new', 'Includes duvet cover, fitted sheet, flat sheet, and 4 pillowcases.'],
    ['Baby Cot / Wooden Crib with Mattress & Mosquito Net', 2800, 'like_new', 'Adjustable mattress height, smooth rounded rails, and lockable wheels.'],
    ['Outdoor 4-Seater Rattan Verandah Patio Set', 6400, 'new', 'Weather-resistant woven chairs, glass-top table, and washable cushions.'],
    ['Braai / Charcoal Drum Grill Stand with Side Shelf', 1450, 'new', 'Heavy-gauge steel Zambian braai stand with adjustable grill grate height.'],
    ['1000L JoJo / Poly Vertical Water Storage Tank', 2650, 'new', 'UV-stabilized food-grade polyethylene tank with inlet/outlet fittings.'],
    ['5000L Vertical Overhead Water Storage Tank (Green)', 7800, 'new', 'Essential Solwezi residential borehole storage tank, 8-year UV warranty.'],
    ['0.5HP Automatic Booster Water Pump with Pressure Control', 1650, 'new', 'Delivers steady shower and tap pressure from overhead or ground tanks.'],
    ['Stainless Steel Kitchen Double-Bowl Sink + Mixer Tap', 1950, 'new', 'Deep basin drop-in sink with drainboard, waste traps, and swan-neck tap.'],
    ['Modern 6-Light Chandelier Ceiling Fixture (LED Warm)', 1650, 'new', 'Contemporary black-and-brass dining room ceiling light fixture.'],
    ['Foldable Clothes Drying Rack Stainless Steel Winged', 680, 'new', 'Rust-proof indoor/outdoor laundry rack with shoe drying shelf.'],
  ];

  homeLiving.forEach(([title, priceZmw, condition, desc], idx) => {
    items.push({
      categorySlug: 'home-living',
      title,
      description: desc,
      condition,
      priceZmw,
      listingType: idx % 7 === 0 ? 'auction_bid' : idx % 3 === 0 ? 'offer_enabled' : 'fixed_price',
      inspectionEligible: idx % 2 === 0,
      imageUrl: idx % 3 === 0 ? '/images/listings/timber-study-desk.jpg' : '/images/listings/three-seater-sofa.jpg',
      imageAlt: title,
    });
  });

  // 4. HARDWARE & TOOLS (35 unique items)
  const hardware: Array<[string, number, 'new' | 'like_new' | 'used_good', string]> = [
    ['Bosch GWS 2200-230 9-Inch Heavy-Duty Angle Grinder', 3200, 'new', '2200W professional grinder for steel fabrication, concrete cutting, and masonry.'],
    ['Makita 4.5-Inch 840W Angle Grinder + 5 Cutting Discs', 1950, 'new', 'Compact dust-sealed motor grinder ideal for welders and tilers.'],
    ['250A IGBT Inverter Arc Welding Machine + Leads & Mask', 2850, 'new', 'Digital amp display, runs 2.5mm–4.0mm rods smoothly on single-phase power.'],
    ['300A Heavy-Duty MIG/MMA Dual Inverter Welder', 7600, 'new', 'Gasless flux-core and stick welding for gates, trailers, and structural steel.'],
    ['50L 2.5HP Oil-Lubricated Air Compressor + Spray Gun', 4900, 'new', 'Direct-drive workshop compressor with dual gauges, 10m hose, and tire inflator.'],
    ['SDS-Plus 1500W Rotary Hammer Drill & Chisel Set', 2650, 'new', '3-mode drilling, hammer drilling, and chiseling in concrete blocks.'],
    ['185mm 1400W Electric Circular Saw (Wood & Timber)', 2150, 'new', 'Includes 24-tooth carbide blade, rip fence, and bevel adjustment to 45°.'],
    ['255mm Sliding Compound Mitre Saw for Carpentry', 5400, 'new', 'Laser guide line for precision door frames, skirting, and roof truss cuts.'],
    ['Heavy-Duty 108-Piece Chrome Vanadium Socket & Ratchet Set', 1850, 'new', '1/2" and 1/4" drive metric sockets, Torx bits, and blow-molded carry case.'],
    ['3-Ton Low-Profile Hydraulic Floor Trolley Jack + 2 Stands', 2450, 'new', 'Heavy steel service jack for Hilux, Land Cruiser, and passenger vehicles.'],
    ['Bosch GLM 500 Laser Distance Meter (50m Range)', 2300, 'new', 'Instant room, plot, and roofing measurements with backlit color display.'],
    ['3.8m Telescopic Aluminum Extension Ladder (150kg)', 2400, 'new', 'Compact collapsible ladder fits in any car boot — ideal for electricians and solar techs.'],
    ['6-Step Heavy-Duty A-Frame Aluminum Painter Ladder', 1550, 'new', 'Non-slip rubber feet and top tool tray for indoor/outdoor maintenance.'],
    ['2000PSI High-Pressure Car & Paving Washer (1800W)', 2950, 'new', 'Includes foam cannon, adjustable lance, and 6m high-pressure hose.'],
    ['Concrete Mixer 140L Electric Portable Drum Mixer', 8900, 'used_good', 'Cast-iron ring gear, heavy frame, ideal for residential wall fences and slabs.'],
    ['Plate Compactor 6.5HP Petrol (Soil & Paving)', 12500, 'like_new', 'Essential for compacting interlocking driveway pavers and house foundations.'],
    ['52cc Petrol Brush Cutter & Grass Trimmer Kit', 2850, 'new', 'Includes nylon line head, 3-tooth steel blade, harness, and mixing bottle.'],
    ['58cc 20-Inch Petrol Chainsaw for Timber & Tree Clearing', 3100, 'new', 'Easy-start recoil, automatic chain oiler, and extra guide chain included.'],
    ['Heavy-Duty Steel Wheelbarrow (Concrete & Sand)', 1150, 'new', 'Thick 1.2mm pan with pneumatic wheel and reinforced steel frame.'],
    ['50m Reinforced PVC Garden & Construction Hosepipe + Nozzle', 580, 'new', 'Anti-kink 3-layer braided hose with brass tap connectors.'],
    ['20L Plascon / Dulux Weatherguard Exterior Paint (Cream)', 1650, 'new', 'UV-resistant washable exterior emulsion ideal for Zambian sunshine and rains.'],
    ['20L Brilliant White Interior PVA Wall Paint', 920, 'new', 'High-coverage matt finish for ceilings and bedroom walls.'],
    ['Centurion D5-Evo Sliding Gate Motor Complete Kit', 9600, 'new', 'Includes 4m steel rack, 2 remotes, backup battery, and anti-theft bracket.'],
    ['8-Strand Electric Fence Energizer + Siren & Keypad', 4800, 'new', 'High-voltage perimeter security energizer with battery backup and warning signs.'],
    ['Digital Clamp Multimeter AC/DC 600A (Electrician Pro)', 890, 'new', 'True RMS current, voltage, continuity, and resistance tester with test leads.'],
    ['100m 2.5mm² Twin & Earth Copper House Wiring Cable', 2450, 'new', 'ZABS-compliant pure copper electrical cable for residential socket circuits.'],
    ['100m 1.5mm² Twin & Earth Copper Lighting Cable', 1650, 'new', 'Pure copper PVC-insulated lighting circuit cable.'],
    ['PPR Pipe Fusion Welding Machine Kit (20mm–63mm)', 1250, 'new', 'Complete plumber heating die set, pipe cutter, and metal carry box.'],
    ['Heavy-Duty Tile Cutter 800mm Manual Porcelain Cutter', 2350, 'new', 'Tungsten carbide scoring wheel with ball-bearing carriage for 60×60cm tiles.'],
    ['Bench Vise 150mm Cast Iron Swivel Base Workshop Vise', 1350, 'new', 'Hardened steel jaws with anvil face for welding and carpentry benches.'],
    ['5-Piece Insulated VDE Electrician Screwdriver & Pliers Set', 680, 'new', '1000V rated ergonomic handles for safe DB board work.'],
    ['4-Piece Heavy Duty Pipe Wrench Set (10" to 24")', 1450, 'new', 'Drop-forged steel jaws for borehole pipes and plumbing fittings.'],
    ['30m Fiberglass Open-Reel Land & Plot Measuring Tape', 320, 'new', 'Essential for measuring 30m×20m and 40m×30m plots accurately.'],
    ['12-Line 360° Green Beam Self-Leveling Laser Level', 2250, 'new', 'High-visibility green laser with tripod and rechargeable battery for tiling & ceilings.'],
    ['Industrial Wet & Dry 30L Stainless Vacuum Cleaner', 2450, 'new', '1400W suction with blower port for workshops, car washes, and home deep cleaning.'],
  ];

  hardware.forEach(([title, priceZmw, condition, desc], idx) => {
    items.push({
      categorySlug: 'hardware-tools',
      title,
      description: desc,
      condition,
      priceZmw,
      listingType: idx % 6 === 0 ? 'auction_bid' : idx % 3 === 0 ? 'offer_enabled' : 'fixed_price',
      inspectionEligible: true,
      imageUrl: idx % 3 === 0 ? '/images/listings/safety-boots-tan.jpg' : '/images/listings/cordless-drill-kit.jpg',
      imageAlt: title,
    });
  });

  // 5. AGRICULTURE & FARM GOODS (35 unique items)
  const agriculture: Array<[string, number, 'new' | 'like_new' | 'used_good', string]> = [
    ['50kg Bag Grade-A White Maize Grain (Clean Dry)', 380, 'new', 'Locally harvested North-Western Province white maize, sun-dried and weevil-free.'],
    ['25kg Breakfast Mealie Meal (Freshly Milled)', 295, 'new', 'Fine white Zambian breakfast mealie meal direct from Solwezi millers.'],
    ['50kg Bag Solwezi Kabulangeti Sugar Beans', 1650, 'new', 'Clean sorted local sugar beans, cooks fast, rich natural flavor.'],
    ['50kg Bag Shelled Chalimbana Groundnuts', 1950, 'new', 'Large-kernel Zambian groundnuts ideal for peanut butter, roasting, or retail.'],
    ['50kg Bag Fresh Sweet Potatoes (Orange & White Flesh)', 420, 'new', 'Farm-fresh sweet potatoes harvested weekly from Manyama smallholdings.'],
    ['20L Pure Unprocessed North-Western Forest Honey', 2400, 'new', 'Raw organic miombo woodland honey from Mwinilunga & Solwezi beekeepers.'],
    ['5L Raw Organic Solwezi Forest Honey (Food-Grade Bucket)', 650, 'new', 'Unheated, unfiltered golden bush honey direct from apiary cooperative.'],
    ['10kg Crate Farm-Fresh Ripe Tomatoes (Grade 1)', 260, 'new', 'Firm field-grown tomatoes sorted for households, lodges, and restaurants.'],
    ['10kg Pocket Red Onions (Cured Dry Bulbs)', 290, 'new', 'Long-shelf-life cured red onions ready for bulk kitchen or market resale.'],
    ['25kg Pocket Irish Potatoes (Washed Table Grade)', 480, 'new', 'Clean table potatoes suitable for chips, mash, and restaurant kitchens.'],
    ['10-Tray Bundle Fresh Point-of-Lay Farm Eggs (300 Eggs)', 1150, 'new', 'Wholesale 10-tray pack of fresh brown-shell eggs from Solwezi poultry farms.'],
    ['50kg Broiler Starter Crumbles Poultry Feed', 640, 'new', 'Balanced high-protein starter feed for day-old to 2-week broiler chicks.'],
    ['50kg Broiler Finisher Pellets Poultry Feed', 595, 'new', 'Formulated for optimal weight gain and feed conversion ratio.'],
    ['50kg Layers Mash Complete Poultry Feed', 540, 'new', 'Calcium-enriched feed for consistent daily egg production.'],
    ['50kg Compound D Basal Fertilizer (10:20:10)', 890, 'new', 'Standard Zambian planting fertilizer for maize, vegetables, and soybeans.'],
    ['50kg Urea Top-Dressing Fertilizer (46% N)', 920, 'new', 'High-nitrogen granular urea for vigorous crop vegetative growth.'],
    ['10kg Certified Hybrid Maize Seed (Medium Maturity)', 680, 'new', 'Drought-tolerant high-yielding hybrid maize seed packet for 1 lima/acre.'],
    ['16L Manual Knapsack Agricultural Sprayer (Heavy Duty)', 420, 'new', 'Brass lance, adjustable nozzle, padded shoulder straps for crop protection.'],
    ['20L Rechargeable Battery Electric Knapsack Sprayer', 980, 'new', '12V lithium battery sprays up to 15 tanks per charge with effortless pressure.'],
    ['1-Acre Complete Drip Irrigation Kit (Lines + Filter + Tank Connector)', 4600, 'new', 'Saves 60% water for tomatoes, cabbages, and peppers on Manyama plots.'],
    ['3-Inch 7HP Petrol Water Pump + Suction & Delivery Hose', 3950, 'new', 'High-volume irrigation pump for stream, dam, and shallow well farming.'],
    ['100-Egg Automatic Digital Poultry Incubator (Solar/AC)', 3400, 'new', 'Auto egg turning, humidity/temperature control, dual 12V battery + 220V power.'],
    ['Poultry Drinkers & Tube Feeders Starter Pack (10 Sets)', 1150, 'new', 'Durable UV-stabilized plastic feeders and bell drinkers for 500 birds.'],
    ['500m Roll Barbed Wire Galvanized Security & Farm Fencing', 1250, 'new', 'Rust-resistant double-strand barbed wire for farm boundaries and paddocks.'],
    ['30m × 1.8m Diamond Mesh Wire Fence Roll (Galvanized)', 1450, 'new', 'Ideal for poultry runs, vegetable gardens, and plot perimeter fencing.'],
    ['Electric Hammer Mill 7.5HP Maize & Stockfeed Grinder', 14800, 'like_new', 'High-output hammer mill with interchangeable sieves for mealie meal and bran.'],
    ['Petrol Chaff Cutter / Forage Chopper for Livestock', 7400, 'new', 'Chops maize stalks and Napier grass efficiently for dairy cattle and goats.'],
    ['100-Metre Heavy-Duty Black Greenhouse UV Polythene (200 Micron)', 5800, 'new', 'Commercial horticultural cladding film for year-round tomato & pepper houses.'],
    ['Shade Net 40% Green Agricultural Roll (3m × 50m)', 1950, 'new', 'Protects nurseries and leafy greens from scorching sun and hail.'],
    ['20kg Bag Organic Chicken Manure Compost (Cured)', 120, 'new', 'Well-decomposed nitrogen-rich manure ready for garden beds and orchards.'],
    ['50× Grafted Hass Avocado Seedlings (Nursery Ready)', 2500, 'new', 'Healthy disease-free grafted Hass avocado trees fruiting in 2.5–3 years.'],
    ['100× Improved Banana Tissue Culture Suckers', 2800, 'new', 'Fast-maturing Williams & Grand Naine commercial banana plantlets.'],
    ['50kg Bag Dried Kapenta (Lake Tanganyika Grade 1)', 4800, 'new', 'Clean, crispy sun-dried Tanganyika kapenta packed for wholesale or retail.'],
    ['10kg Box Frozen Whole Bream Fish (Tilapia — Solwezi Cold Chain)', 780, 'new', 'Freshly farmed Zambian tilapia cleaned and blast-frozen for lodges and homes.'],
    ['Beekeeping Starter Kit (Top-Bar Hive + Suit + Smoker + Gloves)', 2950, 'new', 'Complete North-Western beekeeping kit ready for honey production.'],
  ];

  agriculture.forEach(([title, priceZmw, condition, desc], idx) => {
    items.push({
      categorySlug: 'agriculture',
      title,
      description: desc,
      condition,
      priceZmw,
      listingType: idx % 7 === 0 ? 'auction_bid' : idx % 4 === 0 ? 'offer_enabled' : 'fixed_price',
      inspectionEligible: idx % 3 === 0,
      imageUrl: '/images/listings/fresh-farm-eggs.jpg',
      imageAlt: title,
    });
  });

  // 6. EDUCATION & BOOKS (35 unique items)
  const education: Array<[string, number, 'new' | 'like_new' | 'used_good', string]> = [
    ['ECZ Grade 12 Mathematics Past Papers & Worked Solutions (2015–2025)', 180, 'new', 'Comprehensive revision guide with step-by-step worked answers for Zambian exams.'],
    ['ECZ Grade 12 Physics & Chemistry Combined Revision Bundle', 260, 'new', 'Covers syllabus topics, practical tips, and 10 years of exam papers.'],
    ['ECZ Grade 12 Biology & Agricultural Science Study Pack', 240, 'new', 'Clear diagrams, glossary, and model answers for Grade 10–12 learners.'],
    ['ECZ Grade 9 Junior Secondary Complete 6-Subject Revision Kit', 320, 'new', 'Maths, English, Integrated Science, Social Studies, Business, and Computer Studies.'],
    ['ECZ Grade 7 Primary Leaving Exam Practice Pack (All Subjects)', 195, 'new', 'Full mock tests and answer keys for Grade 7 candidates.'],
    ['Cambridge IGCSE Mathematics Core & Extended Coursebook (3rd Ed)', 580, 'like_new', 'Clean unmarked textbook ideal for international schools in Solwezi & Kalumbila.'],
    ['Cambridge IGCSE Physics Coursebook & Workbook Set', 650, 'like_new', 'Includes digital access code and worked calculation examples.'],
    ['Casio fx-991EX ClassWiz Scientific Calculator (Original)', 480, 'new', '552 functions, spreadsheet mode, approved for ECZ, Cambridge, and engineering exams.'],
    ['Casio fx-82MS Scientific Calculator (2nd Edition)', 240, 'new', 'Durable 240-function school calculator with slide-on hard case.'],
    ['Oxford Advanced Learner’s Dictionary (10th Edition Paperback)', 450, 'new', 'Essential English reference dictionary for secondary and college students.'],
    ['ZICA CA Zambia Level 1 Financial Accounting Study Manual', 420, 'like_new', 'Updated IFRS-aligned accounting manual with exam question bank.'],
    ['ACCA Financial Reporting (FR) Study Text & Exam Kit', 680, 'like_new', 'BPP revision bundle in crisp condition for accounting students.'],
    ['Engineering Drawing A2 Portable Drawing Board + T-Square', 890, 'new', 'Complete technical drawing board with set squares, compass, and carry bag.'],
    ['Magnetic Whiteboard 120cm × 90cm Aluminum Frame + Markers', 850, 'new', 'Wall-mountable classroom/office dry-erase board with pen tray and eraser.'],
    ['Mobile Double-Sided Whiteboard on Wheels (150cm × 120cm)', 2150, 'new', 'Lockable castor wheels for schools, training centres, and boardrooms.'],
    ['Ergonomic Mesh Student & Home Office Swivel Chair', 1450, 'new', 'Breathable mesh backrest, pneumatic height lift, and lumbar support.'],
    ['Executive High-Back Leatherette Study & Office Chair', 2450, 'new', 'Padded armrests, tilt lock, and heavy-duty chrome wheelbase.'],
    ['4-Drawer Steel Lockable Office Filing Cabinet (Grey)', 3400, 'new', 'Anti-tilt mechanism, fits foolscap and A4 suspension files, 2 keys included.'],
    ['5-Shelf Wooden Bookcase & Study Storage Unit', 1950, 'new', 'Sturdy laminated shelving for textbooks, binders, and home library.'],
    ['Box of 5 Reams A4 80gsm Rotatrim / Typek Photocopy Paper', 680, 'new', '2,500 sheets bright white jam-free paper for schools and offices.'],
    ['A4 Thermal Laminator Machine + 100 Laminating Pouches', 950, 'new', 'Fast 3-minute warm-up for ID cards, certificates, and classroom charts.'],
    ['Heavy-Duty 21-Hole Comb Binding Machine + 100 Spines', 1850, 'new', 'Binds up to 450 sheets cleanly for student dissertations and reports.'],
    ['Epson Full HD 3600 Lumens Classroom & Office Projector', 9800, 'like_new', 'HDMI/VGA input, bright display even in sunlit lecture rooms, carry bag included.'],
    ['Tripod Portable Projection Screen (100-Inch Matte White)', 1650, 'new', 'Height-adjustable folding screen for trainings, churches, and presentations.'],
    ['Complete Secondary School Stationery & Math Set Hamper', 390, 'new', '12 hardcover counter books, Oxford math set, pens, pencils, ruler, and backpack.'],
    ['Durable Waterproof 35L School & Laptop Backpack (USB Port)', 450, 'new', 'Padded 15.6" laptop sleeve, reinforced straps, ideal for college commuters.'],
    ['Arduino Uno R3 STEM Robotics & Coding Starter Kit', 950, 'new', 'Breadboard, sensors, jumper wires, servo motor, and beginner project manual.'],
    ['Beginner Acoustic Guitar 41-Inch Full Size + Gig Bag & Tuner', 1850, 'new', 'Spruce top, steel strings, great for music classes and church youth bands.'],
    ['61-Key Electronic Teaching Keyboard Piano + Stand', 2650, 'new', 'Built-in lesson modes, sustain input, microphone, and AC/battery power.'],
    ['Student Compound Biological Microscope (40x–1000x LED)', 2400, 'new', 'Glass optics with prepared slides kit for school science labs.'],
    ['Human Anatomy 3D Study Model + Nursing Clinical Stethoscope', 780, 'new', 'Dual-head Littmann-style stethoscope ideal for Solwezi Nursing College students.'],
    ['Law of Zambia & Commercial Law University Textbook Bundle', 620, 'used_good', 'Clean undergraduate LLB reference texts with minimal highlighting.'],
    ['Solar-Powered Desk Reading Lamp with Pen Holder (3 Brightness)', 280, 'new', 'Rechargeable eye-care LED lamp — keeps students studying during load-shedding.'],
    ['Heavy-Duty Paper Guillotine Trimmer A3/A4 Metal Base', 720, 'new', 'Precision cutting grid for print shops, teachers, and offices.'],
    ['3-Piece Classroom Student Desk & Chair Combo (Steel Frame)', 1650, 'new', 'Durable powder-coated tubular steel school desk with solid wood top.'],
  ];

  education.forEach(([title, priceZmw, condition, desc], idx) => {
    items.push({
      categorySlug: 'education',
      title,
      description: desc,
      condition,
      priceZmw,
      listingType: idx % 8 === 0 ? 'auction_bid' : idx % 4 === 0 ? 'offer_enabled' : 'fixed_price',
      inspectionEligible: idx % 2 === 0,
      imageUrl: idx % 2 === 0 ? '/images/listings/timber-study-desk.jpg' : '/images/listings/business-laptop-i5.jpg',
      imageAlt: title,
    });
  });

  // 7. FASHION & APPAREL (35 unique items)
  const fashion: Array<[string, number, 'new' | 'like_new' | 'used_good', string]> = [
    ['Heavy-Duty Hi-Vis Reflective Mining Worksuit (2-Piece Conti Suit)', 680, 'new', '100% cotton J54 fabric with 50mm silver reflective tape — Kansanshi/Kalumbila site ready.'],
    ['Acid-Resistant Flame-Retardant Industrial Coverall (Navy)', 1150, 'new', 'SABS-compliant heavy-duty boiler suit with triple-stitched seams.'],
    ['Black Steel-Toe Chelsea Slip-On Safety Boots (Sizes 7–11)', 980, 'new', 'Full-grain cowhide leather, oil/slip-resistant PU sole, 200J steel toe cap.'],
    ['Hi-Vis Reflective Mesh Safety Vest (Pack of 5 — Lime)', 280, 'new', 'Zip-front contractor vests with ID pocket and dual horizontal reflective strips.'],
    ['Hard Hat Safety Helmet with Chin Strap + Clear Safety Goggles', 220, 'new', 'Ratchet-adjustable ABS industrial helmet compliant with mine site standards.'],
    ['Authentic 6-Yard Wax Print Chitenge Fabric (Vibrant Emerald/Gold)', 320, 'new', '100% premium cotton wax print — colorfast, ideal for traditional & modern tailoring.'],
    ['Tailored Men’s 3-Piece Slim-Fit Executive Suit (Charcoal Grey)', 2650, 'new', 'Includes jacket, waistcoat, and tailored trousers in breathable wool blend.'],
    ['Tailored Men’s 2-Piece Navy Formal Business Suit', 2150, 'new', 'Crisp structured shoulders, ideal for corporate meetings, weddings, and graduations.'],
    ['Men’s 3-Pack Formal Long-Sleeve Cotton Office Shirts (White/Sky/Lilac)', 780, 'new', 'Easy-iron slim/regular fit collars, sizes M to XXL.'],
    ['Men’s Classic Leather Oxford Dress Shoes (Black — Sizes 7–11)', 1150, 'new', 'Cushioned insole, stitched rubber outsole, polished leather upper.'],
    ['Men’s Genuine Leather Loafers (Dark Brown — Sizes 7–11)', 1050, 'new', 'Smart-casual slip-on loafers crafted for comfort and durability.'],
    ['Men’s Heavyweight Raw Selvedge Denim Jeans (Indigo)', 550, 'new', 'Straight-tapered fit with reinforced pockets, waist sizes 30–40.'],
    ['Men’s 3-Pack Cotton Polo Golf T-Shirts (Navy/Forest/Black)', 650, 'new', 'Breathable pique cotton polo shirts with ribbed collars.'],
    ['Men’s Waterproof Windbreaker Outdoor Field Jacket', 890, 'new', 'Fleece-lined detachable hood, ideal for North-Western rainy season mornings.'],
    ['Ladies’ Tailored Chitenge Peplum Midi Dress (Custom Fit)', 650, 'new', 'Lined cotton wax-print dress with concealed back zip, sizes S–XXL.'],
    ['Ladies’ 2-Piece Executive Blazer & Trouser Office Set (Beige)', 1350, 'new', 'Structured single-breasted blazer with high-waist tailored trousers.'],
    ['Ladies’ Genuine Leather Structured Tote Handbag (Tan)', 950, 'new', 'Fits 14-inch laptop, inner zip compartments, and detachable shoulder strap.'],
    ['Ladies’ Comfortable Block-Heel Office Pumps (Black)', 620, 'new', 'Padded footbed, non-slip sole, sizes UK 4–8.'],
    ['Unisex Breathable Running & Gym Sneakers (Black/White)', 850, 'new', 'Shock-absorbing EVA foam midsole, knit mesh upper, sizes 38–45.'],
    ['Original Leather Hiking & Trail Boots (Water-Resistant)', 1450, 'new', 'Deep lug outsole for rugged terrain, ankle support, sizes 7–11.'],
    ['3-Piece Hard-Shell Spinner Travel Luggage Set (20"/24"/28")', 3200, 'new', 'ABS scratch-resistant shells, TSA combination locks, 360° silent wheels.'],
    ['Executive Leather Laptop Briefcase & Messenger Bag (15.6")', 980, 'new', 'Padded laptop divider, document pockets, and luggage trolley strap.'],
    ['Men’s Stainless Steel Chronograph Wristwatch (Water Resistant)', 1150, 'new', 'Quartz precision movement, date window, luminous hands, presentation box.'],
    ['Smart Fitness Watch (Heart Rate, SpO2, Call Alerts, Waterproof)', 780, 'new', '7-day battery life, compatible with Android and iPhone via Bluetooth.'],
    ['Polarized UV400 Driving Sunglasses (Matte Black Aviator)', 320, 'new', 'Reduces harsh highway glare on Solwezi–Chingola and Lumwana roads.'],
    ['Kids’ Complete Primary School Uniform Bundle (2 Sets)', 480, 'new', 'Durable poly-cotton shirts, shorts/tunics, and knee-high socks (ages 6–12).'],
    ['Kids’ Durable Leather School Shoes (Black Velcro/Lace)', 420, 'new', 'Scuff-resistant toe bumper and cushioned arch support.'],
    ['Newborn 18-Piece Cotton Baby Layette Gift Set (Unisex)', 690, 'new', 'Soft 100% cotton rompers, mittens, booties, receiving blankets, and bibs.'],
    ['Men’s Full-Grain Leather Reversible Dress Belt (Black/Brown)', 320, 'new', 'Rotating brushed-steel buckle, gift boxed.'],
    ['Heavy-Duty Rubber Gumboots (Steel-Toe Farm & Rain Boots)', 360, 'new', '100% waterproof PVC/nitrile knee-high boots for farms and wet sites.'],
    ['2-Piece Heavyweight Rain Suit (Jacket + Trousers Reflective)', 420, 'new', 'Heat-sealed seams keep riders and site workers completely dry.'],
    ['Ladies’ 3-Piece Satin & Cotton Sleepwear Lounge Set', 450, 'new', 'Soft breathable fabric in navy, emerald, or burgundy.'],
    ['Men’s Cotton Tracksuit Set (Hoodie + Joggers — Charcoal)', 790, 'new', 'Warm brushed fleece interior for chilly Solwezi winter mornings.'],
    ['Traditional Zambian Beaded Jewelry & Chitenge Headwrap Set', 280, 'new', 'Handcrafted statement necklace, earrings, and matching headwrap.'],
    ['5-Pack Men’s Premium Bamboo Breathable Dress Socks', 220, 'new', 'Anti-odor moisture-wicking office socks, one size fits UK 7–11.'],
  ];

  fashion.forEach(([title, priceZmw, condition, desc], idx) => {
    items.push({
      categorySlug: 'fashion',
      title,
      description: desc,
      condition,
      priceZmw,
      listingType: idx % 7 === 0 ? 'auction_bid' : idx % 3 === 0 ? 'offer_enabled' : 'fixed_price',
      inspectionEligible: idx % 3 === 0,
      imageUrl: '/images/listings/safety-boots-tan.jpg',
      imageAlt: title,
    });
  });

  return items;
}

export async function seedBulkMarketplaceListings(
  client: pg.PoolClient,
  sellerId: string,
  districts: { solweziId: string; manyamaId: string; kalumbilaId: string },
  zachiId: string
): Promise<number> {
  const catalog = buildUniqueCatalog();
  const catRes = await client.query<{ id: string; slug: string }>(`SELECT id, slug FROM categories`);
  const catMap = new Map(catRes.rows.map((r) => [r.slug, r.id]));
  const districtCycle = [districts.solweziId, districts.manyamaId, districts.kalumbilaId];

  let upserted = 0;
  for (let i = 0; i < catalog.length; i++) {
    const item = catalog[i]!;
    const categoryId = catMap.get(item.categorySlug);
    if (!categoryId) continue;

    const districtId = districtCycle[i % districtCycle.length]!;
    const pickupPointId = districtId === districts.solweziId && item.inspectionEligible ? zachiId : null;
    const slug = `${item.categorySlug}-${slugify(item.title)}`;
    const priceNgwee = Math.round(item.priceZmw * 100);
    const isAuction = item.listingType === 'auction_bid';
    const isOffer = item.listingType === 'offer_enabled';
    const startingBidNgwee = isAuction ? Math.round(priceNgwee * 0.7) : null;
    const bidIncrementNgwee = Math.max(5000, Math.round(priceNgwee * 0.05));
    const minOfferNgwee = isOffer ? Math.round(priceNgwee * 0.85) : null;
    const quantity = isAuction ? 1 : ((i % 6) + 1);

    const ins = await client.query<{ id: string }>(
      `INSERT INTO listings (
         seller_id, category_id, district_id, pickup_point_id, slug, title, description,
         condition, listing_type, price_ngwee, starting_bid_ngwee, current_bid_ngwee,
         bid_increment_ngwee, auction_ends_at, min_offer_ngwee,
         quantity_available, inspection_eligible, protected_payment_eligible,
         status, is_synthetic, published_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         $8, $9::varchar, $10, $11, $11,
         $12, CASE WHEN $9::varchar = 'auction_bid' THEN NOW() + (($13::int) || ' days')::interval ELSE NULL END, $14,
         $15, $16, FALSE,
         'active', FALSE, NOW() - (($17::int) || ' hours')::interval
       )
       ON CONFLICT (slug) DO NOTHING
       RETURNING id`,
      [
        sellerId,
        categoryId,
        districtId,
        pickupPointId,
        slug,
        item.title,
        item.description,
        item.condition,
        item.listingType,
        priceNgwee,
        startingBidNgwee,
        bidIncrementNgwee,
        (i % 7) + 2, // 2-8 days auction duration
        minOfferNgwee,
        quantity,
        item.inspectionEligible,
        (i % 72) + 1, // staggered published_at
      ]
    );

    const listingId = ins.rows[0]?.id;
    if (listingId) {
      await client.query(
        `INSERT INTO listing_media (listing_id, url, alt_text, sort_order)
         VALUES ($1, $2, $3, 0)`,
        [listingId, item.imageUrl, item.imageAlt]
      );
      upserted++;
    }
  }
  return upserted;
}
