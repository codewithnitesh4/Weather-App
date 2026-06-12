const apiKey = '151b8d52d80496072c7b44ebf1410244';
const defaultCity = 'Delhi';

const cityInput = document.getElementById('cityInput');
const searchBtn = document.getElementById('searchBtn');
const locateBtn = document.getElementById('locateBtn');
const statusMessage = document.getElementById('statusMessage');

const cityNameEl = document.getElementById('cityName');
const weatherDescEl = document.getElementById('weatherDesc');
const tempValueEl = document.getElementById('tempValue');
const feelsLikeEl = document.getElementById('feelsLike');
const humidityEl = document.getElementById('humidity');
const windEl = document.getElementById('wind');
const precipEl = document.getElementById('precip');
const lastUpdatedEl = document.getElementById('lastUpdated');
const forecastListEl = document.getElementById('forecastList');

function setStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.style.background = isError
    ? 'rgba(248, 113, 113, 0.14)'
    : 'rgba(56, 189, 248, 0.13)';
  statusMessage.style.color = isError ? '#fecaca' : '#bae6fd';
}

function formatTime(timestamp) {
  return new Date(timestamp * 1000).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

async function fetchWeather(city) {
  setStatus(`Fetching weather for ${city}...`);

  const geocodeUrl = `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(city)}&limit=1&appid=${apiKey}`;
  const geoRes = await fetch(geocodeUrl);

  if (!geoRes.ok) {
    throw new Error('Unable to resolve that city.');
  }

  const geoData = await geoRes.json();
  if (!geoData.length) {
    throw new Error('No matching city found.');
  }

  const { lat, lon, name, country } = geoData[0];
  const weatherUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${apiKey}`;
  const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${apiKey}`;

  const [weatherRes, forecastRes] = await Promise.all([fetch(weatherUrl), fetch(forecastUrl)]);
  if (!weatherRes.ok || !forecastRes.ok) {
    throw new Error('Weather data could not be loaded.');
  }

  const weatherData = await weatherRes.json();
  const forecastData = await forecastRes.json();
  renderWeather(weatherData, forecastData, `${name}, ${country}`);
}

function renderWeather(weatherData, forecastData, locationLabel) {
  const today = weatherData.main;
  const weather = weatherData.weather[0];
  const wind = weatherData.wind;
  const rain = weatherData.rain?.['1h'] ?? 0;

  cityNameEl.textContent = locationLabel;
  weatherDescEl.textContent = `${weather.main} — ${weather.description}`;
  tempValueEl.textContent = Math.round(today.temp);
  feelsLikeEl.textContent = `${Math.round(today.feels_like)} °C`;
  humidityEl.textContent = `${today.humidity}%`;
  windEl.textContent = `${Math.round(wind.speed)} km/h`;
  precipEl.textContent = `${rain.toFixed(1)} mm`;
  lastUpdatedEl.textContent = `Last update: ${new Date().toLocaleTimeString()}`;

  const dailyForecast = forecastData.list
    .filter((item, index) => index % 8 === 0)
    .slice(0, 7);

  forecastListEl.innerHTML = dailyForecast
    .map((item) => {
      const day = formatTime(item.dt);
      const icon = item.weather[0].icon;
      return `
        <li class="forecast-item">
          <span>${day}</span>
          <span>${Math.round(item.main.temp)}°C</span>
          <span>${item.weather[0].description}</span>
          <img src="https://openweathermap.org/img/wn/${icon}@2x.png" alt="" width="36" height="36" />
        </li>`;
    })
    .join('');

  setStatus(`Live data refreshed for ${locationLabel}.`);
}

async function handleSearch() {
  const city = cityInput.value.trim() || defaultCity;
  if (city) {
    cityInput.value = city;
  }
  try {
    await fetchWeather(city);
  } catch (error) {
    setStatus(error.message, true);
  }
}

async function fetchWeatherByCoords(latitude, longitude) {
  const weatherUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${latitude}&lon=${longitude}&units=metric&appid=${apiKey}`;
  const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${latitude}&lon=${longitude}&units=metric&appid=${apiKey}`;
  const [weatherRes, forecastRes] = await Promise.all([fetch(weatherUrl), fetch(forecastUrl)]);

  if (!weatherRes.ok || !forecastRes.ok) {
    throw new Error('Could not fetch your location weather.');
  }

  return {
    weatherData: await weatherRes.json(),
    forecastData: await forecastRes.json(),
  };
}

async function getFallbackLocation() {
  const res = await fetch('https://ipapi.co/json/');
  if (!res.ok) {
    throw new Error('Could not detect your location.');
  }

  const data = await res.json();
  if (!data.latitude || !data.longitude) {
    throw new Error('Location details are unavailable.');
  }

  return {
    latitude: data.latitude,
    longitude: data.longitude,
    label: `${data.city || 'Your area'}, ${data.country_name || 'Unknown'}`,
  };
}

function isLocalServerContext() {
  return location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1' ||
    location.hostname === '[::1]';
}

async function handleLocation() {
  setStatus('Locating you…');

  try {
    if (!navigator.geolocation) {
      throw new Error('Geolocation is not supported on this browser.');
    }

    if (!window.isSecureContext && !isLocalServerContext()) {
      setStatus('Location access needs a secure context; using the default city instead.');
    }

    const position = await new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      });
    });

    const { latitude, longitude } = position.coords;
    const { weatherData, forecastData } = await fetchWeatherByCoords(latitude, longitude);
    renderWeather(weatherData, forecastData, `${weatherData.name}, ${weatherData.sys.country}`);
    setStatus('Live data updated from your current location.');
    return;
  } catch (error) {
    const isPermissionDenied = error?.code === 1 || error?.name === 'NotAllowedError';

    try {
      const fallback = await getFallbackLocation();
      const { weatherData, forecastData } = await fetchWeatherByCoords(fallback.latitude, fallback.longitude);
      renderWeather(weatherData, forecastData, fallback.label);
      setStatus(isPermissionDenied
        ? 'Using your approximate location because location access was denied.'
        : 'Using your approximate location instead.');
      return;
    } catch (fallbackError) {
      try {
        await fetchWeather(defaultCity);
        setStatus(
          isPermissionDenied
            ? 'Location permission was denied, so the default city weather is being shown.'
            : 'Location data is unavailable right now, so the default city weather is being shown.',
        );
      } catch (defaultCityError) {
        setStatus(
          isPermissionDenied
            ? 'Location permission was denied. Please allow location access in your browser and try again.'
            : error.message || fallbackError.message || defaultCityError.message || 'Location access was denied.',
          true,
        );
      }
    }
  }
}

searchBtn.addEventListener('click', handleSearch);
locateBtn.addEventListener('click', handleLocation);
cityInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') handleSearch();
});

handleSearch();
