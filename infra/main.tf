terraform {
  required_version = ">= 1.6"
  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.0"
    }
  }
}
variable "account_id" { type = string }
variable "zone_id" { type = string }
variable "hostname" { type = string }
variable "worker" {
  type    = string
  default = "sjt-fleet-manager"
}
variable "self_hosted" {
  type    = bool
  default = false
}
# Wrangler owns the code and assets. Use separate hostnames for a staged cutover.
resource "cloudflare_workers_custom_domain" "app" {
  count       = var.self_hosted ? 0 : 1
  account_id  = var.account_id
  zone_id     = var.zone_id
  hostname    = var.hostname
  service     = var.worker
  environment = "production"
}
resource "cloudflare_zero_trust_tunnel_cloudflared" "home" {
  count      = var.self_hosted ? 1 : 0
  account_id = var.account_id
  name       = var.worker
  config_src = "cloudflare"
}
resource "cloudflare_zero_trust_tunnel_cloudflared_config" "home" {
  count      = var.self_hosted ? 1 : 0
  account_id = var.account_id
  tunnel_id  = cloudflare_zero_trust_tunnel_cloudflared.home[0].id
  config = {
    ingress = [{ hostname = var.hostname, service = "http://web:80" }, { service = "http_status:404" }]
  }
}
resource "cloudflare_dns_record" "home" {
  count   = var.self_hosted ? 1 : 0
  zone_id = var.zone_id
  name    = var.hostname
  type    = "CNAME"
  content = "${cloudflare_zero_trust_tunnel_cloudflared.home[0].id}.cfargotunnel.com"
  proxied = true
  ttl     = 1
}
