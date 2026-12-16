# The site is static: nothing is built, web/ is served (stamped, below). Every
# rig in tools/ and everything under blender/ is development-side and stays
# out of the image.
FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/nginx.conf
COPY web/ /usr/share/nginx/html/

# The code has no fingerprints in its names, and the proxy in front of this
# (Cloudflare) hands every .js/.css/.json to browsers with max-age=14400
# whatever nginx says - so a deploy reached nobody for four hours, and the
# owner's phone ran yesterday's app.js. Every reference to one of the site's
# own top-level files is stamped here with a hash of the code: a new build is
# a new address. The document itself is no-cache, so it always names the
# current one. (Vendored three.js, under ./vendor/, is left alone.)
RUN cd /usr/share/nginx/html \
 && V=$(cat *.js *.css | md5sum | cut -c1-10) \
 && sed -i -E "s#(\./[A-Za-z0-9_]+\.(js|css|json))(['\"])#\1?v=$V\3#g" *.html *.js \
 && echo "stamped $V"

EXPOSE 8080
