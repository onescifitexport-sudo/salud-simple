import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { BrandHeader, Button, C, Card, Chip, Notice, Page, PageTitle, SectionTitle } from "@/components/salud/ui";
import { describeAllergyConflicts } from "@/lib/salud/allergy-utils";
import { isValidDateKey, pantryStatus, sortPantry } from "@/lib/salud/diary-utils";
import { CATEGORY_ORDER, CATEGORY_TRANSLATION, todayKey, type GroceryCategory } from "@/lib/salud/model";

export default function PantryScreen() {
  const { state, upsertPantryItem, removePantryItem, addToList } = useSalud();
  const es = state.language === "es";
  const today = todayKey();
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState("");
  const [category, setCategory] = useState<GroceryCategory>("other");
  const [expiresOn, setExpiresOn] = useState("");
  const [notice, setNotice] = useState("");

  const items = useMemo(() => sortPantry(state.pantry ?? [], today), [state.pantry, today]);

  const addItem = () => {
    const cleanName = name.trim();
    if (!cleanName) { setNotice(es ? "Escribe el nombre del producto." : "Type the product name."); return; }
    if (expiresOn.trim() !== "" && !isValidDateKey(expiresOn.trim())) {
      setNotice(es ? "La fecha de vencimiento debe tener formato AAAA-MM-DD (o déjala vacía)." : "Expiry date must be YYYY-MM-DD (or leave it empty).");
      return;
    }
    const qty = Number(quantity.replace(",", "."));
    upsertPantryItem({
      name: cleanName,
      quantity: Number.isFinite(qty) && qty > 0 ? qty : 1,
      unit: unit.trim(),
      category,
      expiresOn: expiresOn.trim() === "" ? null : expiresOn.trim(),
      addedOn: today,
    });
    setName(""); setQuantity("1"); setUnit(""); setExpiresOn(""); setNotice("");
  };

  const sendToShopping = (itemName: string, itemCategory: GroceryCategory) => {
    const result = addToList([{ name: itemName, category: itemCategory, quantity: 1, source: "manual" }]);
    if (result.blocked.length > 0) {
      setNotice(describeAllergyConflicts(result.blocked.flatMap((b) => b.conflicts)));
    } else {
      setNotice(es ? `«${itemName}» se agregó a tu lista de compras.` : `“${itemName}” was added to your shopping list.`);
    }
  };

  const statusText = (status: ReturnType<typeof pantryStatus>["status"], days: number | null): string => {
    if (status === "expired") return es ? `Vencido hace ${Math.abs(days ?? 0)} d` : `Expired ${Math.abs(days ?? 0)}d ago`;
    if (status === "expiringSoon") return days === 0 ? (es ? "Vence hoy" : "Expires today") : (es ? `Vence en ${days} d` : `Expires in ${days}d`);
    if (status === "ok") return es ? `Vence en ${days} d` : `Expires in ${days}d`;
    return es ? "Sin fecha" : "No date";
  };
  const statusColor = (status: ReturnType<typeof pantryStatus>["status"]) =>
    status === "expired" ? C.red : status === "expiringSoon" ? "#FFB340" : status === "ok" ? C.green : C.muted;

  return (
    <Page>
      <BrandHeader />
      <PageTitle
        title={es ? "Despensa" : "Pantry"}
        subtitle={es ? "Lo que tienes en casa y cuándo vence. Lo próximo a vencer alimenta tu lista de compras." : "What you have at home and when it expires. Soon-to-expire items feed your shopping list."}
        eyebrow={es ? "En casa" : "At home"}
      />
      <Card style={styles.card}>
        <SectionTitle title={es ? "Agregar a la despensa" : "Add to pantry"} />
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder={es ? "Producto (ej. Leche)" : "Product (e.g. Milk)"} placeholderTextColor={C.muted} />
        <View style={styles.twoCol}>
          <View style={styles.flex}><Text style={styles.label}>{es ? "Cantidad" : "Quantity"}</Text>
            <TextInput style={styles.input} value={quantity} onChangeText={setQuantity} keyboardType="decimal-pad" placeholderTextColor={C.muted} /></View>
          <View style={styles.flex}><Text style={styles.label}>{es ? "Unidad (opcional)" : "Unit (optional)"}</Text>
            <TextInput style={styles.input} value={unit} onChangeText={setUnit} placeholder={es ? "pzas, kg, litros…" : "pcs, kg, liters…"} placeholderTextColor={C.muted} /></View>
        </View>
        <View style={styles.chipWrap}>
          {CATEGORY_ORDER.map((cat) => (
            <Chip key={cat} title={CATEGORY_TRANSLATION[cat]} active={category === cat} onPress={() => setCategory(cat)} />
          ))}
        </View>
        <Text style={styles.label}>{es ? "Vencimiento (AAAA-MM-DD, opcional)" : "Expiry (YYYY-MM-DD, optional)"}</Text>
        <TextInput style={styles.input} value={expiresOn} onChangeText={setExpiresOn} placeholder="2026-06-15" placeholderTextColor={C.muted} autoCapitalize="none" />
        {notice ? <Notice title={es ? "Despensa" : "Pantry"} body={notice} tone="blue" icon="basket-outline" /> : null}
        <Button title={es ? "Agregar producto" : "Add product"} icon="add-circle-outline" onPress={addItem} />
      </Card>

      <SectionTitle title={es ? "En tu despensa" : "In your pantry"} />
      {items.length === 0 ? (
        <Notice title={es ? "Despensa vacía" : "Empty pantry"} body={es ? "Agrega lo que tienes en casa para vigilar vencimientos." : "Add what you have at home to watch expiry dates."} tone="blue" icon="basket-outline" />
      ) : items.map((item) => {
        const { status, days } = pantryStatus(item, today);
        return (
          <Card key={item.id} style={styles.entryCard}>
            <View style={styles.entryRow}>
              <Text style={styles.entryText}>{item.name}</Text>
              <Pressable onPress={() => removePantryItem(item.id)} accessibilityLabel={es ? "Eliminar" : "Delete"}>
                <Ionicons name="trash-outline" size={17} color={C.red} />
              </Pressable>
            </View>
            <Text style={styles.helper}>
              {item.quantity}{item.unit ? ` ${item.unit}` : ""} · {CATEGORY_TRANSLATION[item.category]}
              {item.expiresOn ? ` · ${item.expiresOn}` : ""}
            </Text>
            <Text style={[styles.status, { color: statusColor(status) }]}>{statusText(status, days)}</Text>
            <Button
              title={es ? "A la lista de compras" : "To shopping list"}
              icon="cart-outline" variant="secondary"
              onPress={() => sendToShopping(item.name, item.category)}
            />
          </Card>
        );
      })}
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { gap: 9, backgroundColor: "rgba(18, 21, 29, 0.78)", borderColor: "rgba(190, 205, 230, 0.20)" },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  label: { color: C.muted, fontSize: 11, fontWeight: "600", marginTop: 3 },
  input: { minHeight: 46, borderWidth: 1, borderColor: C.outline, borderRadius: 13, backgroundColor: "rgba(25, 29, 38, 0.76)", color: C.text, fontSize: 14, paddingHorizontal: 12 },
  twoCol: { flexDirection: "row", gap: 9 },
  flex: { flex: 1 },
  helper: { color: C.muted, fontSize: 12, lineHeight: 17 },
  status: { fontSize: 12, fontWeight: "700" },
  entryCard: { gap: 6, backgroundColor: "rgba(18, 21, 29, 0.70)", borderColor: "rgba(190, 205, 230, 0.16)", marginBottom: 8 },
  entryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  entryText: { color: C.text, fontSize: 13, fontWeight: "600", lineHeight: 18, flex: 1 },
});
