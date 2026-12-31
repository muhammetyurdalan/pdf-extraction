from django.contrib.auth.base_user import BaseUserManager
from django.db.models import Manager


class CompanyMixin:
    def of(self, user):
        """
        Rows of the user's company. Resolvers must start every query here: it is
        what keeps the companies apart.
        """
        if not user.company_id:
            return self.none()
        return self.filter(company_id=user.company_id)


class CompanyManager(CompanyMixin, Manager):
    pass


class UserManager(CompanyMixin, BaseUserManager):
    def create_user(self, email, password=None, **kwargs):
        if not email:
            raise ValueError('Email is required')
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **kwargs)
        user.set_password(password)
        user.save()
        return user

    def create_superuser(self, email, password=None, **kwargs):
        # For the Django admin. Has no company, so cannot use the site itself
        kwargs.update(role='ADMIN', is_superuser=True)
        return self.create_user(email, password, **kwargs)
