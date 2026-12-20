import { StyleSheet, Text, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { BrandHeader, Button, C, Card, Chip, Notice, Page, PageTitle, SectionTitle } from "@/components/salud/ui";
import { FOODS, FOOD_NUTRITION } from "@/lib/salud/data";
import { catalogSourceStats, classifyNutrientOrigin, FOOD_SOURCES } from "@/lib/salud/sources";
import { trpc } from "@/lib/trpc";

/**
 * Administration panel (role-gated). Shows the security audit trail: login,
 * logout and sync events recorded server-side. The query itself requires the
 * admin role on the server — this screen only renders what the server allows.
 */
export default function AdminScreen() {
  const { state } = useSalud();
  const es = state.language === "es";
  const me = trpc.auth.me.useQuery(undefined, { retry: false });
  const audit = trpc.admin.auditLogs.useQuery({ limit: 50 }, { retry: false, enabled: me.data?.role === "admin" });

  return (
    <Page>
      <BrandHeader />
      <PageTitle title={es ? "Administración" : "Administration"} subtitle={es ? "Auditoría de seguridad y privacidad" : "Security and privacy audit"} />

      {me.isPending ? <Text style={styles.helper}>{es ? "Comprobando permisos…" : "Checking permissions…"}</Text> : null}

      {me.data && me.data.role !== "admin" ? (
        <Notice
          title={es ? "Acceso restringido" : "Restricted"}
          body={es ? "Este panel requiere el rol admin de la cuenta. Tu sesión actual no lo tiene." : "This panel requires the admin account role. Your current session does not have it."}
          tone="yellow"
          icon="shield-outline"
        />
      ) : null}

      {!me.data && !me.isPending ? (
        <Notice
          title={es ? "Sin sesión" : "No session"}
          body={es ? "Inicia sesión con la cuenta administradora para ver la auditoría." : "Sign in with the administrator account to view the audit trail."}
          tone="yellow"
          icon="log-in-outline"
        />
      ) : null}

      {me.data?.role === "admin" ? (
        <>
          <SectionTitle title={es ? "Fuentes alimentarias internacionales" : "International food sources"} />
          <Text style={styles.helper}>
            {es
              ? "Registro de fuentes (§10). Estar en el directorio no garantiza calidad automática. No se muestra ninguna clave; las claves viven solo en el servidor."
              : "Source registry (§10). Directory inclusion is not an automatic quality guarantee. No key is shown; keys live only on the server."}
          </Text>
          {(() => {
            const stats = catalogSourceStats(FOODS, FOOD_NUTRITION);
            return (
              <>
                <Text style={styles.meta}>
                  {es ? "Alimentos del catálogo: " : "Catalog foods: "}{stats.totalFoods}
                  {` · ${es ? "sin fuente verificable: " : "without verifiable source: "}${stats.foodsWithoutVerifiableSource}`}
                  {` · ${es ? "perfiles no disponibles: " : "profiles unavailable: "}${stats.profilesUnavailable}`}
                </Text>
                <Text style={styles.meta}>
                  {es ? "Países cubiertos por el catálogo local: " : "Countries covered by the local catalog: "}
                  {stats.countriesCovered.length ? stats.countriesCovered.join(", ") : es ? "ninguno declarado (genérico)" : "none declared (generic)"}
                </Text>
              </>
            );
          })()}
          {FOOD_SOURCES.map((source) => (
            <Card key={source.id} style={styles.row}>
              <View style={styles.rowHead}>
                <Text style={styles.action}>{source.name}</Text>
                <Chip title={source.connection} icon={source.connection === "active-no-key" ? "checkmark-circle-outline" : source.connection === "requires-server-key" ? "key-outline" : "book-outline"} />
              </View>
              <Text style={styles.meta}>{source.organization} · {source.coverage}</Text>
              <Text style={styles.meta}>{source.infoType}</Text>
              <Text style={styles.meta}>{source.qualityNote}</Text>
              <Text style={styles.meta}>{source.termsNote}</Text>
              {(() => {
                const origins = new Set(Object.values(FOOD_NUTRITION).flatMap((rec) => (rec.profiles ?? []).map((pr) => classifyNutrientOrigin(pr))));
                return origins.size ? <Text style={styles.meta}>{es ? "Orígenes de nutrientes presentes en el catálogo: " : "Nutrient origins present in the catalog: "}{[...origins].join(", ")}</Text> : null;
              })()}
            </Card>
          ))}
          <SectionTitle title={es ? "Registro de auditoría" : "Audit log"} />
          <Text style={styles.helper}>
            {es
              ? "Eventos de autenticación y sincronización. No contiene contraseñas, claves ni contenido de salud."
              : "Authentication and sync events. It contains no passwords, keys or health content."}
          </Text>
          {audit.isPending ? <Text style={styles.helper}>{es ? "Cargando…" : "Loading…"}</Text> : null}
          {audit.isError ? (
            <Notice title={es ? "No disponible" : "Unavailable"} body={es ? "No se pudo leer el registro (¿sin base de datos en este servidor?)." : "Could not read the log (no database on this server?)."} tone="red" icon="alert-circle-outline" />
          ) : null}
          {audit.data?.length === 0 ? <Text style={styles.helper}>{es ? "Todavía no hay eventos registrados." : "No events recorded yet."}</Text> : null}
          {audit.data?.map((row) => (
            <Card key={row.id} style={styles.row}>
              <View style={styles.rowHead}>
                <Text style={styles.action}>{row.action}</Text>
                <Chip title={row.createdAt.slice(0, 10)} icon="time-outline" />
              </View>
              <Text style={styles.meta}>{row.meta ?? "—"}</Text>
              <Text style={styles.meta}>{es ? "Usuario: " : "User: "}{row.userId ?? "—"}</Text>
            </Card>
          ))}
          <Button title={es ? "Actualizar" : "Refresh"} icon="refresh-outline" variant="secondary" onPress={() => void audit.refetch()} />
        </>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  helper: { color: C.muted, fontSize: 12, lineHeight: 18 },
  row: { gap: 6 },
  rowHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  action: { color: C.text, fontSize: 14, fontWeight: "700" },
  meta: { color: C.muted, fontSize: 12, fontWeight: "600" },
});
