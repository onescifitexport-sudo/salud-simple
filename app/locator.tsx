import { useMemo, useState } from "react";
import { Linking, StyleSheet, Text, TextInput, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";

import { useSalud } from "@/components/salud/provider";
import { BrandHeader, Button, C, Card, Chip, Notice, Page, PageTitle, SectionTitle } from "@/components/salud/ui";
import { trpc } from "@/lib/trpc";
import {
  PLACE_CATEGORIES,
  buildPlaceQuery,
  distanceKm,
  formatDistance,
  googleMapsDirectionsUrl,
  googleMapsSearchUrl,
  type PlaceCategoryKey,
  type PlaceCoordinates,
} from "@/lib/salud/places";

/**
 * Smart Food Locator.
 *
 * Places come from the server-only Google Places proxy; without a configured
 * key the screen says so and offers external Google Maps links instead of
 * invented results. Device location is requested only when the user taps
 * "Use my location" (explicit consent), lives only in this screen's memory,
 * and is never saved. A listing never proves a food is in stock there.
 */
export default function LocatorScreen() {
  const { state } = useSalud();
  const es = state.language === "es";
  const params = useLocalSearchParams<{ food?: string }>();

  const [food, setFood] = useState(params.food ?? "");
  // Fase 19: default area from the profile the user already entered (city/country text only — never stored coordinates). Editable in the field below.
  const [area, setArea] = useState(() => [state.profile.city, state.profile.country].filter(Boolean).join(", "));
  const [category, setCategory] = useState<PlaceCategoryKey>("supermarket");
  const [userCoords, setUserCoords] = useState<PlaceCoordinates | null>(null);
  const [locationNote, setLocationNote] = useState<string | null>(null);
  const [searchedQuery, setSearchedQuery] = useState<string | null>(null);

  const query = useMemo(
    () => buildPlaceQuery({ food, category, area }, state.language),
    [food, category, area, state.language],
  );

  const search = trpc.places.search.useQuery(
    { query: searchedQuery ?? query, languageCode: state.language, bias: userCoords },
    { enabled: searchedQuery !== null, retry: false, staleTime: 5 * 60_000 },
  );

  const runSearch = () => {
    setSearchedQuery(query);
    void search.refetch();
  };

  const handleUseMyLocation = async () => {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      setLocationNote(
        es
          ? "Permiso de ubicación denegado. Puedes escribir tu ciudad o región manualmente."
          : "Location permission denied. You can type your city or region manually.",
      );
      return;
    }
    try {
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setUserCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      setLocationNote(
        es
          ? "Ubicación usada solo para esta búsqueda; no se guarda."
          : "Location used only for this search; it is not saved.",
      );
    } catch {
      setLocationNote(
        es
          ? "No se pudo obtener tu ubicación. Escribe tu ciudad o región manualmente."
          : "Your location could not be obtained. Type your city or region manually.",
      );
    }
  };

  const openExternal = (url: string) => void Linking.openURL(url);
  const places = search.data?.places ?? [];
  const configured = search.data?.available ?? false;

  return (
    <Page>
      <BrandHeader />
      <View>
        <PageTitle title={es ? "Encontrar dónde comprar" : "Find where to buy"} />
        <Text style={styles.intro}>
          {es
            ? "Busca establecimientos por tipo de comercio, ciudad o región, o por un alimento concreto. Que un local aparezca no confirma que tenga ese producto en existencia."
            : "Search places by shop type, city or region, or by a specific food. A place appearing does not confirm it stocks that product."}
        </Text>
      </View>

      <View>
        <SectionTitle title={es ? "Categoría" : "Category"} />
        <View style={styles.chipWrap}>
          {PLACE_CATEGORIES.map((c) => (
            <Chip
              key={c.key}
              title={c.label[state.language]}
              active={category === c.key}
              onPress={() => setCategory(c.key)}
            />
          ))}
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{es ? "Alimento (opcional)" : "Food (optional)"}</Text>
        <TextInput
          value={food}
          onChangeText={setFood}
          placeholder={es ? "Ej. lentejas, aguacate…" : "E.g. lentils, avocado…"}
          placeholderTextColor={C.muted}
          style={styles.input}
          accessibilityLabel={es ? "Alimento a buscar" : "Food to search for"}
        />
        <Text style={styles.label}>{es ? "Ciudad o región" : "City or region"}</Text>
        <TextInput
          value={area}
          onChangeText={setArea}
          placeholder={es ? "Ej. Guadalajara, CDMX, Antioquia…" : "E.g. Guadalajara, Mexico City…"}
          placeholderTextColor={C.muted}
          style={styles.input}
          accessibilityLabel={es ? "Ciudad o región" : "City or region"}
        />
        <Text style={styles.privacyNote}>
          {es
            ? "La búsqueda manual no guarda tu ubicación. Solo se usa tu posición si la activas abajo, y tampoco se guarda."
            : "Manual search does not store your location. Your position is only used if you enable it below, and is not stored either."}
        </Text>
        {locationNote ? <Text style={styles.locationNote}>{locationNote}</Text> : null}
      </View>

      <View style={styles.actions}>
        <Button title={es ? "Buscar establecimientos" : "Search places"} icon="search-outline" onPress={runSearch} disabled={search.isFetching} />
        <Button
          title={es ? "Abrir en Google Maps" : "Open in Google Maps"}
          icon="map-outline"
          variant="secondary"
          onPress={() => openExternal(googleMapsSearchUrl(query))}
        />
        <Button
          title={userCoords ? (es ? "Ubicación activada" : "Location on") : es ? "Usar mi ubicación" : "Use my location"}
          icon="locate-outline"
          variant="ghost"
          onPress={() => void handleUseMyLocation()}
        />
      </View>

      {search.isFetching ? (
        <Text style={styles.status}>{es ? "Buscando…" : "Searching…"}</Text>
      ) : searchedQuery !== null && !configured ? (
        <Notice
          tone="yellow"
          icon="map-outline"
          body={
            es
              ? "El buscador interno no está configurado en este servidor, así que no se muestran establecimientos de ejemplo. Usa «Abrir en Google Maps» para buscarlos directamente en Google Maps."
              : "The in-app search is not configured on this server, so no sample places are shown. Use “Open in Google Maps” to search Google Maps directly."
          }
        />
      ) : searchedQuery !== null && places.length === 0 ? (
        <Notice tone="blue" icon="search-outline" body={es ? "Sin resultados para esa búsqueda. Prueba otra ciudad o categoría." : "No results for that search. Try another city or category."} />
      ) : null}

      {places.map((place) => {
        const km = distanceKm(userCoords, place.latitude != null && place.longitude != null ? { latitude: place.latitude, longitude: place.longitude } : null);
        const distanceLabel = formatDistance(km, state.language);
        return (
          <Card key={place.id} style={styles.placeCard}>
            <View style={styles.placeHead}>
              <Ionicons name="storefront-outline" color={C.green} size={20} />
              <View style={styles.flex}>
                <Text style={styles.placeName}>{place.name}</Text>
                {place.address ? <Text style={styles.placeMeta}>{place.address}</Text> : null}
                <Text style={styles.placeMeta}>
                  {[
                    distanceLabel,
                    place.rating != null ? `★ ${place.rating}${place.ratingCount != null ? ` (${place.ratingCount})` : ""}` : null,
                    place.openNow === true ? (es ? "Abierto ahora" : "Open now") : place.openNow === false ? (es ? "Cerrado ahora" : "Closed now") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </View>
            </View>
            <Text style={styles.stockNote}>
              {es
                ? "Distancia y horarios según Google Maps. La disponibilidad de un producto concreto debe confirmarse en el establecimiento."
                : "Distance and hours per Google Maps. Availability of a specific product must be confirmed at the shop."}
            </Text>
            <View style={styles.placeActions}>
              <Button
                title={es ? "Cómo llegar" : "Directions"}
                icon="navigate-outline"
                onPress={() => openExternal(googleMapsDirectionsUrl(place))}
              />
              {place.googleMapsUri ? (
                <Button title={es ? "Ver en Google Maps" : "View in Google Maps"} icon="map-outline" variant="secondary" onPress={() => openExternal(place.googleMapsUri as string)} />
              ) : null}
            </View>
          </Card>
        );
      })}

      <Notice
        tone="blue"
        icon="information-circle-outline"
        body={
          es
            ? "El mapa interactivo integrado requiere una compilación nativa con clave de JavaScript de Google Maps; mientras tanto, cada establecimiento abre la navegación real en Google Maps."
            : "The embedded interactive map requires a native build with a Google Maps JavaScript key; meanwhile every place opens real navigation in Google Maps."
        }
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  intro: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 6 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  fieldGroup: { gap: 8 },
  label: { color: C.text, fontSize: 13, fontWeight: "700" },
  input: {
    backgroundColor: `${C.green}10`,
    borderColor: `${C.green}30`,
    borderWidth: 1,
    borderRadius: 14,
    color: C.text,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  privacyNote: { color: C.muted, fontSize: 12, lineHeight: 17 },
  locationNote: { color: C.green, fontSize: 12, fontWeight: "700" },
  actions: { gap: 10 },
  status: { color: C.muted, fontSize: 14 },
  flex: { flex: 1 },
  placeCard: { gap: 10 },
  placeHead: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  placeName: { color: C.text, fontSize: 16, fontWeight: "800" },
  placeMeta: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  stockNote: { color: C.muted, fontSize: 12, lineHeight: 17 },
  placeActions: { gap: 8 },
});
