#!/usr/bin/env node

const path = require('path')
const { spawn } = require('child_process')
const electronPath = process.env['ELECTRON_PATH'] ? process.env['ELECTRON_PATH'] : require('electron')

const args = process.argv.slice(2)
const pathToMain = path.join(__dirname, 'orca_electron.js')
args.unshift(path.resolve(pathToMain))

// Chromium's OS sandbox needs user namespaces (refused by Docker's default
// seccomp profile) or a setuid-root chrome-sandbox helper (refused under
// no-new-privileges and cap_drop: ALL). It stays off; the pages run without
// Node instead (src/util/secure-web-preferences.js) and the container runs as
// an unprivileged user (deployment/Dockerfile).
// See https://github.com/electron/electron/issues/17972
args.push('--no-sandbox')

spawn(electronPath, args, { stdio: 'inherit' })
