#!/bin/sh
set -eu
cd "$(dirname "$0")"
rm -rf App/Web
mkdir -p App/Web
cp -R ../html/. App/Web/
