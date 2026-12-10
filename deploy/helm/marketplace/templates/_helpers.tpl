{{- define "marketplace.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "marketplace.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{- define "marketplace.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" }}
app.kubernetes.io/name: {{ include "marketplace.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{- define "marketplace.selectorLabels" -}}
app.kubernetes.io/name: {{ include "marketplace.name" .root }}
app.kubernetes.io/instance: {{ .root.Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end }}

{{- define "marketplace.image" -}}
{{- printf "%s:%s" .repository .tag }}
{{- end }}

{{- define "marketplace.secretName" -}}
{{- default (printf "%s-secrets" (include "marketplace.fullname" .)) .Values.secrets.existingSecret }}
{{- end }}

{{- define "marketplace.host" -}}
{{- printf "%s-%s.%s.svc.%s" (include "marketplace.fullname" .root) .component .root.Release.Namespace .root.Values.clusterDomain }}
{{- end }}

{{- define "marketplace.checksums" -}}
checksum/config: {{ include (print .Template.BasePath "/configmap.yaml") . | sha256sum }}
{{- if not .Values.secrets.existingSecret }}
checksum/secret: {{ include (print .Template.BasePath "/secret.yaml") . | sha256sum }}
{{- end }}
{{- end }}

{{- define "marketplace.scrapeAnnotations" -}}
{{- if .root.Values.metrics.scrapeAnnotations }}
prometheus.io/scrape: "true"
prometheus.io/port: {{ .port | quote }}
prometheus.io/path: /metrics
{{- end }}
{{- end }}

{{- define "marketplace.backendEnv" -}}
envFrom:
  - configMapRef:
      name: {{ include "marketplace.fullname" . }}-config
  - secretRef:
      name: {{ include "marketplace.secretName" . }}
{{- end }}

{{- define "marketplace.migrateContainer" -}}
- name: migrate
  image: {{ include "marketplace.image" .Values.images.migrate }}
  imagePullPolicy: {{ .Values.images.migrate.pullPolicy }}
  command: ["npx", "prisma", "migrate", "deploy"]
  env:
    - name: DATABASE_URL
      valueFrom:
        secretKeyRef:
          name: {{ include "marketplace.secretName" . }}
          key: DATABASE_URL
    - name: HOME
      value: /tmp
    - name: npm_config_cache
      value: /tmp/.npm
  securityContext:
    {{- toYaml .Values.containerSecurityContext | nindent 4 }}
  resources:
    {{- toYaml .Values.migrations.resources | nindent 4 }}
  volumeMounts:
    - name: tmp
      mountPath: /tmp
{{- end }}

