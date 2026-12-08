/**
 * Quick picks of "Que transportez-vous ?" — the same ids and unit weights as
 * the client app (lib/model/load_catalog.dart): the server sizes the truck
 * from each line's profile id and kg (functions/lib/vehicle_advisor.js).
 * Generated from the app catalogue; keep the two in step.
 */
export interface LoadPick { id: string; profile: string; label: string; unit: string; kg: number; step: number; icon: string; }
export interface LoadCategory { id: string; label: string; icon: string; items: LoadPick[]; }

export const LOAD_CATEGORIES: LoadCategory[] = [
  { id: 'house_moving', label: "Déménagement", icon: 'assets/load/couch_and_lamp.png', items: [
    { id: 'sofa', profile: 'sofa', label: "Canapé", unit: "pièce(s)", kg: 60, step: 1, icon: 'assets/load/couch_and_lamp.png' },
    { id: 'bed', profile: 'bed', label: "Lit / matelas", unit: "pièce(s)", kg: 40, step: 1, icon: 'assets/load/bed.png' },
    { id: 'wardrobe', profile: 'wardrobe', label: "Armoire", unit: "pièce(s)", kg: 80, step: 1, icon: 'assets/load/door.png' },
    { id: 'table', profile: 'table', label: "Table & chaises", unit: "pièce(s)", kg: 40, step: 1, icon: 'assets/load/chair.png' },
    { id: 'boxes', profile: 'boxes', label: "Cartons", unit: "carton(s)", kg: 12, step: 1, icon: 'assets/load/package.png' },
    { id: 'fridge', profile: 'fridge', label: "Réfrigérateur", unit: "pièce(s)", kg: 70, step: 1, icon: 'assets/load/ice.png' },
  ] },
  { id: 'commercial_merchandise', label: "Marchandises", icon: 'assets/load/shopping_bags.png', items: [
    { id: 'goods_boxes', profile: 'goods_boxes', label: "Cartons de marchandise", unit: "carton(s)", kg: 15, step: 1, icon: 'assets/load/package.png' },
    { id: 'bags', profile: 'bags', label: "Sacs", unit: "sac(s)", kg: 10, step: 1, icon: 'assets/load/shopping_bags.png' },
    { id: 'produce', profile: 'produce', label: "Fruits & légumes", unit: "cagette(s)", kg: 15, step: 1, icon: 'assets/load/watermelon.png' },
    { id: 'drinks', profile: 'drinks', label: "Boissons", unit: "pack(s)", kg: 10, step: 1, icon: 'assets/load/cup_with_straw.png' },
    { id: 'oil', profile: 'oil', label: "Huile", unit: "bidon(s) 25 L", kg: 25, step: 1, icon: 'assets/load/oil_drum.png' },
    { id: 'cart', profile: 'cart', label: "Courses", unit: "sac(s)", kg: 8, step: 1, icon: 'assets/load/shopping_cart.png' },
  ] },
  { id: 'appliances', label: "Électroménager", icon: 'assets/load/ice.png', items: [
    { id: 'fridge', profile: 'fridge', label: "Réfrigérateur", unit: "pièce(s)", kg: 70, step: 1, icon: 'assets/load/ice.png' },
    { id: 'washer', profile: 'washer', label: "Machine à laver", unit: "pièce(s)", kg: 70, step: 1, icon: 'assets/load/bubbles.png' },
    { id: 'oven', profile: 'oven', label: "Cuisinière / four", unit: "pièce(s)", kg: 50, step: 1, icon: 'assets/load/cooking.png' },
    { id: 'tv', profile: 'tv', label: "Télévision", unit: "pièce(s)", kg: 15, step: 1, icon: 'assets/load/television.png' },
    { id: 'ac', profile: 'ac', label: "Climatiseur", unit: "pièce(s)", kg: 40, step: 1, icon: 'assets/load/snowflake.png' },
    { id: 'dishwasher', profile: 'dishwasher', label: "Lave-vaisselle", unit: "pièce(s)", kg: 45, step: 1, icon: 'assets/load/fork_and_knife_with_plate.png' },
  ] },
  { id: 'construction', label: "Construction", icon: 'assets/load/brick.png', items: [
    { id: 'cement', profile: 'cement', label: "Ciment", unit: "sac(s)", kg: 50, step: 1, icon: 'assets/load/package.png' },
    { id: 'sand', profile: 'sand', label: "Sable", unit: "m³", kg: 1600, step: 0.5, icon: 'assets/load/bucket.png' },
    { id: 'gravel', profile: 'gravel', label: "Gravier", unit: "m³", kg: 1600, step: 0.5, icon: 'assets/load/rock.png' },
    { id: 'bricks', profile: 'bricks', label: "Briques", unit: "pièce(s)", kg: 2.5, step: 1, icon: 'assets/load/brick.png' },
    { id: 'rebar', profile: 'rebar', label: "Fer à béton", unit: "barre(s)", kg: 10, step: 1, icon: 'assets/load/nut_and_bolt.png' },
    { id: 'wood', profile: 'wood', label: "Bois", unit: "planche(s)", kg: 15, step: 1, icon: 'assets/load/wood.png' },
  ] },
  { id: 'heavy_equipment', label: "Engins & machines", icon: 'assets/load/tractor.png', items: [
    { id: 'generator', profile: 'generator', label: "Groupe électrogène", unit: "pièce(s)", kg: 400, step: 1, icon: 'assets/load/high_voltage.png' },
    { id: 'machine', profile: 'machine', label: "Machine industrielle", unit: "pièce(s)", kg: 1000, step: 1, icon: 'assets/load/gear.png' },
    { id: 'tractor', profile: 'tractor', label: "Tracteur", unit: "pièce(s)", kg: 3000, step: 1, icon: 'assets/load/tractor.png' },
    { id: 'car', profile: 'car', label: "Voiture", unit: "pièce(s)", kg: 1300, step: 1, icon: 'assets/load/automobile.png' },
    { id: 'scooter', profile: 'scooter', label: "Moto / scooter", unit: "pièce(s)", kg: 150, step: 1, icon: 'assets/load/motor_scooter.png' },
    { id: 'tools', profile: 'tools', label: "Outillage / compresseur", unit: "pièce(s)", kg: 100, step: 1, icon: 'assets/load/hammer_and_wrench.png' },
  ] },
  { id: 'else', label: "Divers", icon: 'assets/load/package.png', items: [
    { id: 'boxes', profile: 'boxes', label: "Cartons", unit: "carton(s)", kg: 12, step: 1, icon: 'assets/load/package.png' },
    { id: 'luggage', profile: 'luggage', label: "Valises", unit: "pièce(s)", kg: 20, step: 1, icon: 'assets/load/luggage.png' },
    { id: 'bike', profile: 'bike', label: "Vélo", unit: "pièce(s)", kg: 15, step: 1, icon: 'assets/load/bicycle.png' },
    { id: 'scooter', profile: 'scooter', label: "Moto / scooter", unit: "pièce(s)", kg: 150, step: 1, icon: 'assets/load/motor_scooter.png' },
    { id: 'plants', profile: 'plants', label: "Plantes", unit: "pièce(s)", kg: 15, step: 1, icon: 'assets/load/potted_plant.png' },
    { id: 'toolbox', profile: 'toolbox', label: "Outils", unit: "pièce(s)", kg: 20, step: 1, icon: 'assets/load/toolbox.png' },
  ] },
];
