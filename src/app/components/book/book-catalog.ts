/**
 * Quick picks of "Que transportez-vous ?" — the same ids and unit weights as
 * the client app (lib/model/load_catalog.dart): the server sizes the truck
 * from each line's profile id and kg (functions/lib/vehicle_advisor.js).
 * Generated from the app catalogue; keep the two in step.
 */
/** One text in the site's three languages. */
export interface Tx { fr: string; en: string; ar: string; }

export interface LoadPick { id: string; profile: string; label: Tx; unit: Tx; kg: number; step: number; icon: string; }
export interface LoadCategory { id: string; label: Tx; icon: string; items: LoadPick[]; }

export const LOAD_CATEGORIES: LoadCategory[] = [
  { id: 'house_moving', label: { fr: "Déménagement", en: "House moving", ar: "نقل الأثاث" }, icon: 'assets/load/couch_and_lamp.png', items: [
    { id: 'sofa', profile: 'sofa', label: { fr: "Canapé", en: "Sofa", ar: "كنبة" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 60, step: 1, icon: 'assets/load/couch_and_lamp.png' },
    { id: 'bed', profile: 'bed', label: { fr: "Lit / matelas", en: "Bed / mattress", ar: "سرير" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 40, step: 1, icon: 'assets/load/bed.png' },
    { id: 'wardrobe', profile: 'wardrobe', label: { fr: "Armoire", en: "Wardrobe", ar: "خزانة" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 80, step: 1, icon: 'assets/load/door.png' },
    { id: 'table', profile: 'table', label: { fr: "Table & chaises", en: "Table & chairs", ar: "طاولة وكراسي" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 40, step: 1, icon: 'assets/load/chair.png' },
    { id: 'boxes', profile: 'boxes', label: { fr: "Cartons", en: "Boxes", ar: "كراتين" }, unit: { fr: "carton(s)", en: "box(es)", ar: "كرتونة" }, kg: 12, step: 1, icon: 'assets/load/package.png' },
    { id: 'fridge', profile: 'fridge', label: { fr: "Réfrigérateur", en: "Fridge", ar: "ثلاجة" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 70, step: 1, icon: 'assets/load/ice.png' },
  ] },
  { id: 'commercial_merchandise', label: { fr: "Marchandises", en: "Goods", ar: "بضائع" }, icon: 'assets/load/shopping_bags.png', items: [
    { id: 'goods_boxes', profile: 'goods_boxes', label: { fr: "Cartons de marchandise", en: "Goods boxes", ar: "كراتين سلع" }, unit: { fr: "carton(s)", en: "box(es)", ar: "كرتونة" }, kg: 15, step: 1, icon: 'assets/load/package.png' },
    { id: 'bags', profile: 'bags', label: { fr: "Sacs", en: "Bags", ar: "أكياس" }, unit: { fr: "sac(s)", en: "bag(s)", ar: "كيس" }, kg: 10, step: 1, icon: 'assets/load/shopping_bags.png' },
    { id: 'produce', profile: 'produce', label: { fr: "Fruits & légumes", en: "Fruit & veg", ar: "خضر وغلال" }, unit: { fr: "cagette(s)", en: "crate(s)", ar: "صندوق" }, kg: 15, step: 1, icon: 'assets/load/watermelon.png' },
    { id: 'drinks', profile: 'drinks', label: { fr: "Boissons", en: "Drinks", ar: "مشروبات" }, unit: { fr: "pack(s)", en: "pack(s)", ar: "علبة" }, kg: 10, step: 1, icon: 'assets/load/cup_with_straw.png' },
    { id: 'oil', profile: 'oil', label: { fr: "Huile", en: "Oil", ar: "زيت" }, unit: { fr: "bidon(s) 25 L", en: "can(s) 25 L", ar: "بيدون 25 ل" }, kg: 25, step: 1, icon: 'assets/load/oil_drum.png' },
    { id: 'cart', profile: 'cart', label: { fr: "Courses", en: "Groceries", ar: "مشتريات" }, unit: { fr: "sac(s)", en: "bag(s)", ar: "كيس" }, kg: 8, step: 1, icon: 'assets/load/shopping_cart.png' },
  ] },
  { id: 'appliances', label: { fr: "Électroménager", en: "Appliances", ar: "أجهزة منزلية" }, icon: 'assets/load/ice.png', items: [
    { id: 'fridge', profile: 'fridge', label: { fr: "Réfrigérateur", en: "Fridge", ar: "ثلاجة" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 70, step: 1, icon: 'assets/load/ice.png' },
    { id: 'washer', profile: 'washer', label: { fr: "Machine à laver", en: "Washing machine", ar: "غسالة" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 70, step: 1, icon: 'assets/load/bubbles.png' },
    { id: 'oven', profile: 'oven', label: { fr: "Cuisinière / four", en: "Cooker / oven", ar: "فرن" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 50, step: 1, icon: 'assets/load/cooking.png' },
    { id: 'tv', profile: 'tv', label: { fr: "Télévision", en: "TV", ar: "تلفاز" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 15, step: 1, icon: 'assets/load/television.png' },
    { id: 'ac', profile: 'ac', label: { fr: "Climatiseur", en: "Air conditioner", ar: "مكيف" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 40, step: 1, icon: 'assets/load/snowflake.png' },
    { id: 'dishwasher', profile: 'dishwasher', label: { fr: "Lave-vaisselle", en: "Dishwasher", ar: "غسالة صحون" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 45, step: 1, icon: 'assets/load/fork_and_knife_with_plate.png' },
  ] },
  { id: 'construction', label: { fr: "Construction", en: "Construction", ar: "مواد البناء" }, icon: 'assets/load/brick.png', items: [
    { id: 'cement', profile: 'cement', label: { fr: "Ciment", en: "Cement", ar: "إسمنت" }, unit: { fr: "sac(s)", en: "bag(s)", ar: "كيس" }, kg: 50, step: 1, icon: 'assets/load/package.png' },
    { id: 'sand', profile: 'sand', label: { fr: "Sable", en: "Sand", ar: "رمل" }, unit: { fr: "m³", en: "m³", ar: "م³" }, kg: 1600, step: 0.5, icon: 'assets/load/bucket.png' },
    { id: 'gravel', profile: 'gravel', label: { fr: "Gravier", en: "Gravel", ar: "حصى" }, unit: { fr: "m³", en: "m³", ar: "م³" }, kg: 1600, step: 0.5, icon: 'assets/load/rock.png' },
    { id: 'bricks', profile: 'bricks', label: { fr: "Briques", en: "Bricks", ar: "ياجور" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 2.5, step: 1, icon: 'assets/load/brick.png' },
    { id: 'rebar', profile: 'rebar', label: { fr: "Fer à béton", en: "Rebar", ar: "حديد بناء" }, unit: { fr: "barre(s)", en: "bar(s)", ar: "قضيب" }, kg: 10, step: 1, icon: 'assets/load/nut_and_bolt.png' },
    { id: 'wood', profile: 'wood', label: { fr: "Bois", en: "Wood", ar: "خشب" }, unit: { fr: "planche(s)", en: "plank(s)", ar: "لوح" }, kg: 15, step: 1, icon: 'assets/load/wood.png' },
  ] },
  { id: 'heavy_equipment', label: { fr: "Engins & machines", en: "Machinery", ar: "آلات ومعدات" }, icon: 'assets/load/tractor.png', items: [
    { id: 'generator', profile: 'generator', label: { fr: "Groupe électrogène", en: "Generator", ar: "مولد كهربائي" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 400, step: 1, icon: 'assets/load/high_voltage.png' },
    { id: 'machine', profile: 'machine', label: { fr: "Machine industrielle", en: "Industrial machine", ar: "آلة صناعية" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 1000, step: 1, icon: 'assets/load/gear.png' },
    { id: 'tractor', profile: 'tractor', label: { fr: "Tracteur", en: "Tractor", ar: "جرار" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 3000, step: 1, icon: 'assets/load/tractor.png' },
    { id: 'car', profile: 'car', label: { fr: "Voiture", en: "Car", ar: "سيارة" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 1300, step: 1, icon: 'assets/load/automobile.png' },
    { id: 'scooter', profile: 'scooter', label: { fr: "Moto / scooter", en: "Motorbike / scooter", ar: "دراجة نارية" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 150, step: 1, icon: 'assets/load/motor_scooter.png' },
    { id: 'tools', profile: 'tools', label: { fr: "Outillage / compresseur", en: "Tools / compressor", ar: "معدات" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 100, step: 1, icon: 'assets/load/hammer_and_wrench.png' },
  ] },
  { id: 'else', label: { fr: "Divers", en: "Other", ar: "أخرى" }, icon: 'assets/load/package.png', items: [
    { id: 'boxes', profile: 'boxes', label: { fr: "Cartons", en: "Boxes", ar: "كراتين" }, unit: { fr: "carton(s)", en: "box(es)", ar: "كرتونة" }, kg: 12, step: 1, icon: 'assets/load/package.png' },
    { id: 'luggage', profile: 'luggage', label: { fr: "Valises", en: "Suitcases", ar: "حقائب" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 20, step: 1, icon: 'assets/load/luggage.png' },
    { id: 'bike', profile: 'bike', label: { fr: "Vélo", en: "Bicycle", ar: "دراجة" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 15, step: 1, icon: 'assets/load/bicycle.png' },
    { id: 'scooter', profile: 'scooter', label: { fr: "Moto / scooter", en: "Motorbike / scooter", ar: "دراجة نارية" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 150, step: 1, icon: 'assets/load/motor_scooter.png' },
    { id: 'plants', profile: 'plants', label: { fr: "Plantes", en: "Plants", ar: "نباتات" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 15, step: 1, icon: 'assets/load/potted_plant.png' },
    { id: 'toolbox', profile: 'toolbox', label: { fr: "Outils", en: "Tools", ar: "أدوات" }, unit: { fr: "pièce(s)", en: "piece(s)", ar: "قطعة" }, kg: 20, step: 1, icon: 'assets/load/toolbox.png' },
  ] },
];
