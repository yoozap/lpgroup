# The site is static: web/ is served, after two passes over its own code
# (below). Every rig in tools/ and everything under blender/ is
# development-side and stays out of the image.
FROM node:22-alpine AS build
WORKDIR /w
COPY web/ .

# The page's own code goes out minified. It is written to be read - app.js is
# more comment than code - and a phone was downloading and tokenising all of
# it: 336 KB gzipped of JavaScript where 137 does the same work (app.js alone
# 193 -> 63), site.css 33 -> 14. File by file, never bundled, so every import
# specifier and the import map in index.html stand as written; the source in
# the repository is what is edited and what the dev server (serve.py) serves.
RUN npm install -g esbuild@0.28.1 \
 && for f in *.js; do esbuild "$f" --minify --target=es2022 --log-level=error --allow-overwrite --outfile="$f" || exit 1; done \
 && for f in *.css; do esbuild "$f" --minify --log-level=error --allow-overwrite --outfile="$f" || exit 1; done

# The code has no fingerprints in its names, and the proxy in front of this
# (Cloudflare) hands every .js/.css/.json to browsers with max-age=14400
# whatever nginx says - so a deploy reached nobody for four hours, and the
# owner's phone ran yesterday's app.js. Every reference to one of the site's
# own top-level files is stamped here with a hash of the code:
# a new build is a new address. The document itself is no-cache, so it always
# names the current one. (Vendored three.js, under ./vendor/, is left alone.)
# The models are stamped each with its OWN hash, not the code's: stamped with
# the code they were a new address on every deploy, and every visitor fetched
# 3 MB of unchanged geometry again after each one.
RUN for f in *.glb; do h=$(md5sum "$f" | cut -c1-10); sed -i "s#\./$f\(['\"\`]\)#./$f?v=$h\1#g" *.html *.js; done \
 && V=$(cat *.js *.css *.json | md5sum | cut -c1-10) \
 && sed -i -E "s#(\./[A-Za-z0-9_-]+\.(js|css|json))(['\"\`])#\1?v=$V\3#g" *.html *.js \
 && echo "stamped $V"

FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build /w/ /usr/share/nginx/html/

EXPOSE 8080
